import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";

import {
  getOrganizationServices,
  getOrganizationServiceOperatingHours,
  updateOrganizationServiceOperatingHours,
} from "../lib/api.js";

const WEEKDAYS = [
  { dayOfWeek: 0, name: "Sunday" },
  { dayOfWeek: 1, name: "Monday" },
  { dayOfWeek: 2, name: "Tuesday" },
  { dayOfWeek: 3, name: "Wednesday" },
  { dayOfWeek: 4, name: "Thursday" },
  { dayOfWeek: 5, name: "Friday" },
  { dayOfWeek: 6, name: "Saturday" },
];

function createDefaultDays() {
  return WEEKDAYS.map(({ dayOfWeek }) => ({
    dayOfWeek,
    isClosed: true,
    opensAt: null,
    closesAt: null,
  }));
}

function normalizeDays(days) {
  if (!Array.isArray(days) || days.length === 0) {
    return createDefaultDays();
  }

  const byDay = new Map(days.map((day) => [day.dayOfWeek, day]));

  return WEEKDAYS.map(({ dayOfWeek }) => {
    const day = byDay.get(dayOfWeek);

    if (!day) {
      return {
        dayOfWeek,
        isClosed: true,
        opensAt: null,
        closesAt: null,
      };
    }

    return {
      dayOfWeek,
      isClosed: day.isClosed,
      opensAt: day.isClosed ? null : day.opensAt || "",
      closesAt: day.isClosed ? null : day.closesAt || "",
    };
  });
}

function validateDays(days) {
  const errors = {};

  for (const day of days) {
    if (day.isClosed) continue;

    if (!day.opensAt || !day.closesAt) {
      errors[day.dayOfWeek] = "Opening and closing times are required.";
      continue;
    }

    if (day.opensAt >= day.closesAt) {
      errors[day.dayOfWeek] = "Closing time must be later than opening time.";
    }
  }

  return errors;
}

function OperatingHoursPage() {
  const {
    organization,
    membership,
    loading: overviewLoading,
    error: overviewError,
  } = useOutletContext();

  const organizationId = organization?.id;
  const canManage =
    membership?.role === "OWNER" && organization?.approvalStatus === "APPROVED";

  const organizationIdRef = useRef(organizationId);
  organizationIdRef.current = organizationId;

  const serviceRequestRef = useRef(0);
  const hoursRequestRef = useRef(0);
  const saveLockRef = useRef(false);

  const [servicesState, setServicesState] = useState({
    services: [],
    loading: true,
    error: null,
  });

  const [selectedServiceId, setSelectedServiceId] = useState("");

  const [hoursState, setHoursState] = useState({
    serviceId: null,
    days: createDefaultDays(),
    loading: false,
    error: null,
  });

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  useEffect(() => {
    if (!organizationId || !canManage) {
      setServicesState({
        services: [],
        loading: false,
        error: null,
      });
      setSelectedServiceId("");
      return undefined;
    }

    const controller = new AbortController();
    const requestId = ++serviceRequestRef.current;

    setServicesState({
      services: [],
      loading: true,
      error: null,
    });
    setSelectedServiceId("");

    getOrganizationServices(organizationId, controller.signal)
      .then((services) => {
        if (
          controller.signal.aborted ||
          serviceRequestRef.current !== requestId ||
          organizationIdRef.current !== organizationId
        ) {
          return;
        }

        setServicesState({
          services,
          loading: false,
          error: null,
        });

        setSelectedServiceId(services[0]?.id || "");
      })
      .catch((error) => {
        if (
          !controller.signal.aborted &&
          error.name !== "AbortError" &&
          serviceRequestRef.current === requestId
        ) {
          setServicesState({
            services: [],
            loading: false,
            error: error.message || "Unable to load services.",
          });
        }
      });

    return () => controller.abort();
  }, [organizationId, canManage]);

  useEffect(() => {
    if (!organizationId || !selectedServiceId || !canManage) {
      setHoursState({
        serviceId: null,
        days: createDefaultDays(),
        loading: false,
        error: null,
      });
      return undefined;
    }

    const controller = new AbortController();
    const requestId = ++hoursRequestRef.current;

    setHoursState({
      serviceId: selectedServiceId,
      days: createDefaultDays(),
      loading: true,
      error: null,
    });

    setSaveError(null);
    setSuccessMessage(null);

    getOrganizationServiceOperatingHours(
      organizationId,
      selectedServiceId,
      controller.signal,
    )
      .then((result) => {
        if (
          controller.signal.aborted ||
          hoursRequestRef.current !== requestId ||
          organizationIdRef.current !== organizationId
        ) {
          return;
        }

        setHoursState({
          serviceId: selectedServiceId,
          days: normalizeDays(result.days),
          loading: false,
          error: null,
        });
      })
      .catch((error) => {
        if (
          !controller.signal.aborted &&
          error.name !== "AbortError" &&
          hoursRequestRef.current === requestId
        ) {
          setHoursState({
            serviceId: selectedServiceId,
            days: createDefaultDays(),
            loading: false,
            error: error.message || "Unable to load operating hours.",
          });
        }
      });

    return () => controller.abort();
  }, [organizationId, selectedServiceId, canManage]);

  function updateDay(dayOfWeek, changes) {
    setHoursState((current) => ({
      ...current,
      days: current.days.map((day) =>
        day.dayOfWeek === dayOfWeek ? { ...day, ...changes } : day,
      ),
    }));

    setSaveError(null);
    setSuccessMessage(null);
  }

  function handleClosedChange(day, isClosed) {
    updateDay(day.dayOfWeek, {
      isClosed,
      opensAt: isClosed ? null : day.opensAt || "09:00",
      closesAt: isClosed ? null : day.closesAt || "17:00",
    });
  }

  async function handleSave(event) {
    event.preventDefault();

    if (saveLockRef.current || hoursState.loading) return;

    if (!organizationId || !selectedServiceId) {
      setSaveError("Select a service before saving operating hours.");
      return;
    }

    const validationErrors = validateDays(hoursState.days);

    if (Object.keys(validationErrors).length > 0) {
      setSaveError("Correct the highlighted operating hours before saving.");
      return;
    }

    saveLockRef.current = true;

    const requestOrganizationId = organizationId;
    const requestServiceId = selectedServiceId;

    const payload = {
      days: hoursState.days.map((day) => ({
        dayOfWeek: day.dayOfWeek,
        isClosed: day.isClosed,
        opensAt: day.isClosed ? null : day.opensAt,
        closesAt: day.isClosed ? null : day.closesAt,
      })),
    };

    setSaving(true);
    setSaveError(null);
    setSuccessMessage(null);

    try {
      const result = await updateOrganizationServiceOperatingHours(
        requestOrganizationId,
        requestServiceId,
        payload,
      );

      if (
        organizationIdRef.current !== requestOrganizationId ||
        selectedServiceId !== requestServiceId
      ) {
        return;
      }

      setHoursState({
        serviceId: requestServiceId,
        days: normalizeDays(result.days),
        loading: false,
        error: null,
      });

      setSuccessMessage("Operating hours saved successfully.");
    } catch (error) {
      if (
        organizationIdRef.current === requestOrganizationId &&
        selectedServiceId === requestServiceId
      ) {
        setSaveError(error.message || "Unable to save operating hours.");
      }
    } finally {
      saveLockRef.current = false;
      setSaving(false);
    }
  }

  async function handleRefresh() {
    if (!organizationId || !selectedServiceId || hoursState.loading || saving) {
      return;
    }

    const requestOrganizationId = organizationId;
    const requestServiceId = selectedServiceId;
    const requestId = ++hoursRequestRef.current;
    const controller = new AbortController();

    setHoursState((current) => ({
      ...current,
      loading: true,
      error: null,
    }));
    setSaveError(null);
    setSuccessMessage(null);

    try {
      const result = await getOrganizationServiceOperatingHours(
        requestOrganizationId,
        requestServiceId,
        controller.signal,
      );

      if (
        controller.signal.aborted ||
        hoursRequestRef.current !== requestId ||
        organizationIdRef.current !== requestOrganizationId ||
        selectedServiceId !== requestServiceId
      ) {
        return;
      }

      setHoursState({
        serviceId: requestServiceId,
        days: normalizeDays(result.days),
        loading: false,
        error: null,
      });
    } catch (error) {
      if (
        !controller.signal.aborted &&
        hoursRequestRef.current === requestId &&
        organizationIdRef.current === requestOrganizationId &&
        selectedServiceId === requestServiceId
      ) {
        setHoursState((current) => ({
          ...current,
          loading: false,
          error: error.message || "Unable to load operating hours.",
        }));
      }
    }
  }

  if (overviewLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
        Loading organization...
      </div>
    );
  }

  if (overviewError) {
    return (
      <div
        className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
        role="alert"
      >
        {overviewError}
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
        <h1 className="font-semibold text-amber-900">
          Operating-hours management unavailable
        </h1>
        <p className="mt-2 text-sm text-amber-800">
          Only the owner of an approved organization can manage operating hours.
        </p>
      </div>
    );
  }

  const hoursLoading =
    hoursState.loading || hoursState.serviceId !== selectedServiceId;

  const validationErrors = validateDays(hoursState.days);

  return (
    <section className="space-y-6">
      <div>
        <p className="text-sm font-medium text-blue-700">
          Organization workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Operating hours
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Configure the weekly opening schedule for each service. These hours
          use your organization&apos;s configured timezone.
        </p>
        <p className="mt-2 text-xs font-medium text-slate-500">
          Organization timezone: {organization?.timezone || "Not configured"}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label
          htmlFor="operating-hours-service"
          className="mb-2 block text-sm font-semibold text-slate-700"
        >
          Select service
        </label>

        {servicesState.loading ? (
          <p className="text-sm text-slate-500">Loading services...</p>
        ) : servicesState.error ? (
          <div role="alert" className="text-sm text-red-700">
            {servicesState.error}
          </div>
        ) : servicesState.services.length === 0 ? (
          <p className="text-sm text-slate-600">
            No services are available. Create a service before configuring
            operating hours.
          </p>
        ) : (
          <select
            id="operating-hours-service"
            value={selectedServiceId}
            onChange={(event) => {
              setSelectedServiceId(event.target.value);
              setSaveError(null);
              setSuccessMessage(null);
            }}
            disabled={saving}
            className="w-full max-w-xl rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
          >
            {servicesState.services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {selectedServiceId && (
        <form
          onSubmit={handleSave}
          className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-semibold text-slate-900">Weekly schedule</h2>
              <p className="mt-1 text-xs text-slate-500">
                Set one opening interval for each day.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={hoursLoading || saving}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Refresh
            </button>
          </div>

          {hoursLoading ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Loading operating hours...
            </div>
          ) : hoursState.error ? (
            <div className="p-6" role="alert">
              <p className="text-sm text-red-700">{hoursState.error}</p>
              <button
                type="button"
                onClick={handleRefresh}
                className="mt-3 text-sm font-semibold text-blue-700 hover:text-blue-800"
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100">
                {hoursState.days.map((day) => {
                  const dayName =
                    WEEKDAYS.find(
                      (weekday) => weekday.dayOfWeek === day.dayOfWeek,
                    )?.name || "Day";

                  const dayError = validationErrors[day.dayOfWeek];

                  return (
                    <div
                      key={day.dayOfWeek}
                      className="grid gap-4 px-5 py-5 md:grid-cols-[140px_120px_1fr]"
                    >
                      <div className="flex items-center">
                        <span className="text-sm font-semibold text-slate-800">
                          {dayName}
                        </span>
                      </div>

                      <label className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={day.isClosed}
                          onChange={(event) =>
                            handleClosedChange(day, event.target.checked)
                          }
                          disabled={saving}
                          aria-label={`${dayName} closed`}
                          className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
                        />
                        Closed
                      </label>

                      {day.isClosed ? (
                        <p className="flex items-center text-sm text-slate-500">
                          Closed all day
                        </p>
                      ) : (
                        <div className="space-y-2">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="block text-sm text-slate-600">
                              Opens at
                              <input
                                type="time"
                                value={day.opensAt || ""}
                                onChange={(event) =>
                                  updateDay(day.dayOfWeek, {
                                    opensAt: event.target.value,
                                  })
                                }
                                required
                                disabled={saving}
                                aria-label={`${dayName} opens at`}
                                aria-invalid={Boolean(dayError)}
                                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                              />
                            </label>

                            <label className="block text-sm text-slate-600">
                              Closes at
                              <input
                                type="time"
                                value={day.closesAt || ""}
                                onChange={(event) =>
                                  updateDay(day.dayOfWeek, {
                                    closesAt: event.target.value,
                                  })
                                }
                                required
                                disabled={saving}
                                aria-label={`${dayName} closes at`}
                                aria-invalid={Boolean(dayError)}
                                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                              />
                            </label>
                          </div>

                          {dayError && (
                            <p className="text-xs text-red-600" role="alert">
                              {dayError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {saveError && (
                <p
                  role="alert"
                  className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {saveError}
                </p>
              )}

              {successMessage && (
                <p
                  role="status"
                  className="mx-5 mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
                >
                  {successMessage}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
                <p className="text-xs text-slate-500">
                  Overnight hours are not supported.
                </p>

                <button
                  type="submit"
                  disabled={saving || hoursLoading}
                  className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save operating hours"}
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </section>
  );
}

export default OperatingHoursPage;
