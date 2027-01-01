import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";

import {
  createOrganizationServiceCounter,
  getOrganizationServiceCounters,
  getOrganizationServices,
  updateOrganizationServiceCounter,
  updateOrganizationServiceCounterStatus,
} from "../lib/api.js";

const EMPTY_COUNTER_DATA = {
  counters: [],
  availableStaff: [],
};

function StatusBadge({ active }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
        active ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
      }`}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function CountersPage() {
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
  const counterRequestRef = useRef(0);
  const submitLockRef = useRef(false);
  const statusLocksRef = useRef(new Set());

  const [servicesState, setServicesState] = useState({
    services: [],
    loading: true,
    error: null,
  });

  const [selectedServiceId, setSelectedServiceId] = useState("");

  const [counterState, setCounterState] = useState({
    serviceId: null,
    ...EMPTY_COUNTER_DATA,
    loading: false,
    error: null,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingCounter, setEditingCounter] = useState(null);
  const [counterName, setCounterName] = useState("");
  const [assignedStaffUserId, setAssignedStaffUserId] = useState("");
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [updatingCounterIds, setUpdatingCounterIds] = useState(new Set());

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
      setCounterState({
        serviceId: null,
        ...EMPTY_COUNTER_DATA,
        loading: false,
        error: null,
      });
      return undefined;
    }

    const controller = new AbortController();
    const requestId = ++counterRequestRef.current;

    setCounterState({
      serviceId: selectedServiceId,
      ...EMPTY_COUNTER_DATA,
      loading: true,
      error: null,
    });

    getOrganizationServiceCounters(
      organizationId,
      selectedServiceId,
      controller.signal,
    )
      .then((result) => {
        if (
          controller.signal.aborted ||
          counterRequestRef.current !== requestId ||
          organizationIdRef.current !== organizationId
        ) {
          return;
        }

        setCounterState({
          serviceId: selectedServiceId,
          counters: result.counters || [],
          availableStaff: result.availableStaff || [],
          loading: false,
          error: null,
        });
      })
      .catch((error) => {
        if (
          !controller.signal.aborted &&
          error.name !== "AbortError" &&
          counterRequestRef.current === requestId
        ) {
          setCounterState({
            serviceId: selectedServiceId,
            ...EMPTY_COUNTER_DATA,
            loading: false,
            error: error.message || "Unable to load counters.",
          });
        }
      });

    return () => controller.abort();
  }, [organizationId, selectedServiceId, canManage]);

  function resetForm() {
    setFormOpen(false);
    setEditingCounter(null);
    setCounterName("");
    setAssignedStaffUserId("");
    setFormError(null);
  }

  function openCreateForm() {
    if (submitLockRef.current) return;

    setEditingCounter(null);
    setCounterName("");
    setAssignedStaffUserId("");
    setFormError(null);
    setSuccessMessage(null);
    setFormOpen(true);
  }

  function openEditForm(counter) {
    if (submitLockRef.current || statusLocksRef.current.has(counter.id)) {
      return;
    }

    setEditingCounter(counter);
    setCounterName(counter.name);
    setAssignedStaffUserId(counter.assignedStaffUserId || "");
    setFormError(null);
    setSuccessMessage(null);
    setFormOpen(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitLockRef.current) return;
    submitLockRef.current = true;

    setFormError(null);
    setSuccessMessage(null);

    const trimmedName = counterName.trim();

    if (!trimmedName) {
      setFormError("Counter name is required.");
      submitLockRef.current = false;
      return;
    }

    if (trimmedName.length > 80) {
      setFormError("Counter name cannot exceed 80 characters.");
      submitLockRef.current = false;
      return;
    }

    if (!organizationId || !selectedServiceId) {
      setFormError("Select a service before saving a counter.");
      submitLockRef.current = false;
      return;
    }

    const requestOrganizationId = organizationId;
    const requestServiceId = selectedServiceId;
    const payload = {
      name: trimmedName,
      assignedStaffUserId: assignedStaffUserId || null,
    };

    setSubmitting(true);

    try {
      if (editingCounter) {
        const updatedCounter = await updateOrganizationServiceCounter(
          requestOrganizationId,
          requestServiceId,
          editingCounter.id,
          payload,
        );

        if (
          organizationIdRef.current !== requestOrganizationId ||
          selectedServiceId !== requestServiceId
        ) {
          return;
        }

        setCounterState((current) => ({
          ...current,
          counters: current.counters.map((counter) =>
            counter.id === updatedCounter.id ? updatedCounter : counter,
          ),
        }));

        setSuccessMessage("Counter updated successfully.");
      } else {
        const createdCounter = await createOrganizationServiceCounter(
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

        setCounterState((current) => ({
          ...current,
          counters: [...current.counters, createdCounter],
        }));

        setSuccessMessage("Counter created successfully.");
      }

      resetForm();
    } catch (error) {
      if (
        organizationIdRef.current === requestOrganizationId &&
        selectedServiceId === requestServiceId
      ) {
        setFormError(error.message || "Unable to save the counter.");
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleStatusChange(counter) {
    if (submitLockRef.current || statusLocksRef.current.has(counter.id)) {
      return;
    }

    if (
      counter.isActive &&
      !window.confirm(
        `Deactivate "${counter.name}"?\n\nA counter with a called or serving ticket cannot be deactivated.`,
      )
    ) {
      return;
    }

    const requestOrganizationId = organizationId;
    const requestServiceId = selectedServiceId;

    if (!requestOrganizationId || !requestServiceId) return;

    statusLocksRef.current.add(counter.id);

    setUpdatingCounterIds((current) => new Set(current).add(counter.id));
    setStatusError(null);
    setSuccessMessage(null);

    try {
      const updatedCounter = await updateOrganizationServiceCounterStatus(
        requestOrganizationId,
        requestServiceId,
        counter.id,
        !counter.isActive,
      );

      if (
        organizationIdRef.current !== requestOrganizationId ||
        selectedServiceId !== requestServiceId
      ) {
        return;
      }

      setCounterState((current) => ({
        ...current,
        counters: current.counters.map((item) =>
          item.id === updatedCounter.id ? updatedCounter : item,
        ),
      }));

      setSuccessMessage(
        updatedCounter.isActive
          ? `${updatedCounter.name} is now active.`
          : `${updatedCounter.name} has been deactivated.`,
      );
    } catch (error) {
      if (
        organizationIdRef.current === requestOrganizationId &&
        selectedServiceId === requestServiceId
      ) {
        setStatusError(error.message || "Unable to update counter status.");
      }
    } finally {
      statusLocksRef.current.delete(counter.id);

      setUpdatingCounterIds((current) => {
        const next = new Set(current);
        next.delete(counter.id);
        return next;
      });
    }
  }

  async function handleRefresh() {
    if (
      !organizationId ||
      !selectedServiceId ||
      submitLockRef.current ||
      statusLocksRef.current.size > 0
    ) {
      return;
    }

    const requestOrganizationId = organizationId;
    const requestServiceId = selectedServiceId;
    const requestId = ++counterRequestRef.current;
    const controller = new AbortController();

    setCounterState((current) => ({
      ...current,
      loading: true,
      error: null,
    }));

    try {
      const result = await getOrganizationServiceCounters(
        requestOrganizationId,
        requestServiceId,
        controller.signal,
      );

      if (
        controller.signal.aborted ||
        counterRequestRef.current !== requestId ||
        organizationIdRef.current !== requestOrganizationId ||
        selectedServiceId !== requestServiceId
      ) {
        return;
      }

      setCounterState({
        serviceId: requestServiceId,
        counters: result.counters || [],
        availableStaff: result.availableStaff || [],
        loading: false,
        error: null,
      });
    } catch (error) {
      if (
        !controller.signal.aborted &&
        counterRequestRef.current === requestId &&
        organizationIdRef.current === requestOrganizationId &&
        selectedServiceId === requestServiceId
      ) {
        setCounterState((current) => ({
          ...current,
          loading: false,
          error: error.message || "Unable to load counters.",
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
          Counter management unavailable
        </h1>
        <p className="mt-2 text-sm text-amber-800">
          Only the owner of an approved organization can manage counters.
        </p>
      </div>
    );
  }

  const countersLoading =
    counterState.loading || counterState.serviceId !== selectedServiceId;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-blue-700">
            Organization workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Counter management
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Create service counters and assign eligible staff members. Each
            counter can have one staff member assigned.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          disabled={!selectedServiceId || servicesState.loading || submitting}
          className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Add counter
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label
          htmlFor="counter-service"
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
            counters.
          </p>
        ) : (
          <select
            id="counter-service"
            value={selectedServiceId}
            onChange={(event) => {
              resetForm();
              setStatusError(null);
              setSuccessMessage(null);
              setSelectedServiceId(event.target.value);
            }}
            disabled={submitting || statusLocksRef.current.size > 0}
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

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div>
            <h2 className="font-semibold text-slate-900">
              {editingCounter ? "Edit counter" : "Create counter"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Counter names must contain between 1 and 80 characters.
            </p>
          </div>

          {formError && (
            <p
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {formError}
            </p>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="counter-name"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Counter name *
              </label>
              <input
                id="counter-name"
                value={counterName}
                onChange={(event) => setCounterName(event.target.value)}
                maxLength={80}
                required
                disabled={submitting}
                placeholder="e.g. Counter 1"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="counter-staff"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Assign staff member
              </label>
              <select
                id="counter-staff"
                value={assignedStaffUserId}
                onChange={(event) => setAssignedStaffUserId(event.target.value)}
                disabled={submitting}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
              >
                <option value="">Unassigned</option>
                {counterState.availableStaff.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.fullName}
                  </option>
                ))}
                {editingCounter?.assignedStaffUserId &&
                  !counterState.availableStaff.some(
                    (staff) => staff.id === editingCounter.assignedStaffUserId,
                  ) && (
                    <option value={editingCounter.assignedStaffUserId}>
                      {editingCounter.assignedStaff?.fullName ||
                        "Current assignee"}
                    </option>
                  )}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                Only eligible active staff members are listed.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={resetForm}
              disabled={submitting}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Saving..."
                : editingCounter
                  ? "Save changes"
                  : "Create counter"}
            </button>
          </div>
        </form>
      )}

      {successMessage && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {successMessage}
        </p>
      )}

      {statusError && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {statusError}
        </p>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="font-semibold text-slate-900">Service counters</h2>
            <p className="mt-1 text-xs text-slate-500">
              {countersLoading
                ? "Loading..."
                : `${counterState.counters.length} counters`}
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={
              countersLoading ||
              !selectedServiceId ||
              submitting ||
              updatingCounterIds.size > 0
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {countersLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading counters...
          </div>
        ) : counterState.error ? (
          <div className="p-6" role="alert">
            <p className="text-sm text-red-700">{counterState.error}</p>
            <button
              type="button"
              onClick={handleRefresh}
              className="mt-3 text-sm font-semibold text-blue-700 hover:text-blue-800"
            >
              Try again
            </button>
          </div>
        ) : counterState.counters.length === 0 ? (
          <div className="p-10 text-center">
            <h3 className="font-semibold text-slate-900">No counters yet</h3>
            <p className="mt-2 text-sm text-slate-500">
              Add a counter to this service and optionally assign a staff
              member.
            </p>
            <button
              type="button"
              onClick={openCreateForm}
              className="mt-4 text-sm font-semibold text-blue-700 hover:text-blue-800"
            >
              Create the first counter
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {counterState.counters.map((counter) => {
              const isUpdating = updatingCounterIds.has(counter.id);

              return (
                <article
                  key={counter.id}
                  className="flex flex-wrap items-start justify-between gap-4 px-5 py-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="font-semibold text-slate-900">
                        {counter.name}
                      </h3>
                      <StatusBadge active={counter.isActive} />
                    </div>

                    <p className="mt-2 text-sm text-slate-600">
                      {counter.assignedStaff?.fullName
                        ? `Assigned to ${counter.assignedStaff.fullName}`
                        : "No staff assigned"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEditForm(counter)}
                      disabled={isUpdating || submitting || countersLoading}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStatusChange(counter)}
                      disabled={isUpdating || submitting || countersLoading}
                      className={`rounded-lg border px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                        counter.isActive
                          ? "border-red-200 text-red-700 hover:bg-red-50"
                          : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                      }`}
                    >
                      {isUpdating
                        ? "Updating..."
                        : counter.isActive
                          ? "Deactivate"
                          : "Activate"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export default CountersPage;
