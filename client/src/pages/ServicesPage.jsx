import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";

import {
  createOrganizationService,
  getOrganizationServices,
  updateOrganizationService,
  updateOrganizationServiceStatus,
} from "../lib/api.js";

const INITIAL_FORM = {
  name: "",
  description: "",
  tokenPrefix: "",
  baseDurationMinutes: "10",
  maxQueueCapacity: "50",
  allowCustomerCancel: true,
  publicDisplayEnabled: true,
  estimateEnabled: true,
  customerInstructions: "",
};

const ACTIVATION_REQUIREMENT_LABELS = {
  SEVEN_OPERATING_DAYS_REQUIRED:
    "Configure operating hours for all seven days.",
  ACTIVE_COUNTER_REQUIRED:
    "Create and activate at least one counter for this service.",
};

function validateForm(form) {
  const errors = [];

  if (!form.name.trim()) {
    errors.push("Service name is required.");
  } else if (form.name.trim().length > 150) {
    errors.push("Service name cannot exceed 150 characters.");
  }

  if (form.description.length > 10000) {
    errors.push("Description cannot exceed 10,000 characters.");
  }

  if (!/^[A-Z0-9]{1,8}$/.test(form.tokenPrefix)) {
    errors.push("Token prefix must contain 1–8 uppercase letters or numbers.");
  }

  const duration = Number(form.baseDurationMinutes);

  if (
    !Number.isSafeInteger(duration) ||
    duration <= 0 ||
    duration > 2147483647
  ) {
    errors.push("Base duration must be a positive whole number.");
  }

  const capacity = Number(form.maxQueueCapacity);

  if (
    !Number.isSafeInteger(capacity) ||
    capacity <= 0 ||
    capacity > 2147483647
  ) {
    errors.push("Maximum queue capacity must be a positive whole number.");
  }

  if (form.customerInstructions.length > 5000) {
    errors.push("Customer instructions cannot exceed 5,000 characters.");
  }

  return errors;
}

function createServicePayload(form) {
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    tokenPrefix: form.tokenPrefix,
    baseDurationMinutes: Number(form.baseDurationMinutes),
    maxQueueCapacity: Number(form.maxQueueCapacity),
    allowCustomerCancel: form.allowCustomerCancel,
    publicDisplayEnabled: form.publicDisplayEnabled,
    estimateEnabled: form.estimateEnabled,
    customerInstructions: form.customerInstructions.trim() || null,
  };
}

function getFormFromService(service) {
  return {
    name: service.name || "",
    description: service.description || "",
    tokenPrefix: service.tokenPrefix || "",
    baseDurationMinutes: String(service.baseDurationMinutes ?? 10),
    maxQueueCapacity: String(service.maxQueueCapacity ?? 50),
    allowCustomerCancel: service.allowCustomerCancel,
    publicDisplayEnabled: service.publicDisplayEnabled,
    estimateEnabled: service.estimateEnabled,
    customerInstructions: service.customerInstructions || "",
  };
}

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

function ServiceFormFields({ form, onChange, disabled }) {
  return (
    <>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <label
            htmlFor="service-name"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Service name *
          </label>

          <input
            id="service-name"
            name="name"
            value={form.name}
            onChange={onChange}
            maxLength={150}
            required
            disabled={disabled}
            placeholder="e.g. General Consultation"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="service-description"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Description
          </label>

          <textarea
            id="service-description"
            name="description"
            value={form.description}
            onChange={onChange}
            maxLength={10000}
            rows={3}
            disabled={disabled}
            placeholder="Describe this service..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
          />
        </div>

        <div>
          <label
            htmlFor="service-prefix"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Token prefix *
          </label>

          <input
            id="service-prefix"
            name="tokenPrefix"
            value={form.tokenPrefix}
            onChange={onChange}
            required
            maxLength={8}
            disabled={disabled}
            placeholder="e.g. GEN"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm uppercase outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
          />

          <p className="mt-1 text-xs text-slate-500">
            1–8 uppercase letters or numbers.
          </p>
        </div>

        <div>
          <label
            htmlFor="base-duration"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Base duration (minutes) *
          </label>

          <input
            id="base-duration"
            name="baseDurationMinutes"
            type="number"
            min="1"
            max="2147483647"
            step="1"
            value={form.baseDurationMinutes}
            onChange={onChange}
            required
            disabled={disabled}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
          />
        </div>

        <div>
          <label
            htmlFor="max-capacity"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Maximum queue capacity *
          </label>

          <input
            id="max-capacity"
            name="maxQueueCapacity"
            type="number"
            min="1"
            max="2147483647"
            step="1"
            value={form.maxQueueCapacity}
            onChange={onChange}
            required
            disabled={disabled}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
          />
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="customer-instructions"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Customer instructions
          </label>

          <textarea
            id="customer-instructions"
            name="customerInstructions"
            value={form.customerInstructions}
            onChange={onChange}
            maxLength={5000}
            rows={3}
            disabled={disabled}
            placeholder="Instructions customers should see..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
          />
        </div>
      </div>

      <fieldset className="space-y-3 border-t border-slate-100 pt-5">
        <legend className="text-sm font-semibold text-slate-900">
          Customer settings
        </legend>

        {[
          [
            "allowCustomerCancel",
            "Allow customers to cancel their queue entry",
          ],
          ["publicDisplayEnabled", "Enable public display"],
          ["estimateEnabled", "Show estimated waiting time"],
        ].map(([name, label]) => (
          <label
            key={name}
            className="flex items-start gap-3 text-sm text-slate-700"
          >
            <input
              type="checkbox"
              name={name}
              checked={form[name]}
              onChange={onChange}
              disabled={disabled}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-500 disabled:opacity-50"
            />

            <span>{label}</span>
          </label>
        ))}
      </fieldset>
    </>
  );
}

function ServicesPage() {
  const {
    organization,
    membership,
    loading: overviewLoading,
    error: overviewError,
  } = useOutletContext();

  const organizationId = organization?.id;

  // Keep the latest organization ID available to asynchronous handlers.
  const organizationIdRef = useRef(organizationId);
  organizationIdRef.current = organizationId;

  // Synchronous locks prevent duplicate requests before React re-renders.
  const submitLockRef = useRef(false);
  const statusLocksRef = useRef(new Set());
  const refreshLockRef = useRef(false);
  const refreshControllerRef = useRef(null);
  const refreshRequestIdRef = useRef(0);

  const [serviceState, setServiceState] = useState({
    organizationId: null,
    services: [],
    loading: true,
    error: null,
  });

  const [form, setForm] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState([]);
  const [formError, setFormError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [updatingServiceIds, setUpdatingServiceIds] = useState(new Set());
  const [showForm, setShowForm] = useState(false);
  const [editingService, setEditingService] = useState(null);

  const [statusError, setStatusError] = useState(null);


  useEffect(() => {
    if (!organizationId) {
      setServiceState({
        organizationId: null,
        services: [],
        loading: false,
        error: null,
      });

      return undefined;
    }

    // Invalidate any older refresh operation.
    refreshRequestIdRef.current += 1;

    if (refreshControllerRef.current) {
      refreshControllerRef.current.abort();
      refreshControllerRef.current = null;
    }

    refreshLockRef.current = false;

    const controller = new AbortController();

    setServiceState({
      organizationId,
      services: [],
      loading: true,
      error: null,
    });

    getOrganizationServices(organizationId, controller.signal)
      .then((services) => {
        if (
          !controller.signal.aborted &&
          organizationIdRef.current === organizationId
        ) {
          setServiceState({
            organizationId,
            services,
            loading: false,
            error: null,
          });
        }
      })
      .catch((error) => {
        if (
          !controller.signal.aborted &&
          error.name !== "AbortError" &&
          organizationIdRef.current === organizationId
        ) {
          setServiceState({
            organizationId,
            services: [],
            loading: false,
            error: error.message || "Unable to load services.",
          });
        }
      });

    return () => {
      controller.abort();
    };
  }, [organizationId]);

  function updateField(event) {
    const { name, value, type, checked } = event.target;

    setForm((current) => ({
      ...current,
      [name]:
        type === "checkbox"
          ? checked
          : name === "tokenPrefix"
            ? value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "")
                .slice(0, 8)
            : value,
    }));
  }

  function closeForm() {
    setForm(INITIAL_FORM);
    setFormErrors([]);
    setFormError(null);
    setEditingService(null);
    setShowForm(false);
  }

  function openCreateForm() {
    if (submitLockRef.current) return;

    setForm(INITIAL_FORM);
    setFormErrors([]);
    setFormError(null);
    setEditingService(null);
    setSuccessMessage(null);
    setStatusError(null);
    setShowForm(true);
  }

  function openEditForm(service) {
    if (submitLockRef.current || statusLocksRef.current.has(service.id)) {
      return;
    }

    setForm(getFormFromService(service));
    setFormErrors([]);
    setFormError(null);
    setEditingService(service);
    setSuccessMessage(null);
    setStatusError(null);
    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();

    // Acquire the lock synchronously before validation or network activity.
    if (submitLockRef.current) return;

    submitLockRef.current = true;

    setFormError(null);
    setFormErrors([]);
    setSuccessMessage(null);

    const errors = validateForm(form);
    setFormErrors(errors);

    if (errors.length > 0) {
      submitLockRef.current = false;
      return;
    }

    const requestOrganizationId = organizationId;

    if (!requestOrganizationId) {
      setFormError("Organization information is unavailable.");
      submitLockRef.current = false;
      return;
    }

    setSubmitting(true);

    const payload = createServicePayload(form);

    try {
      if (editingService) {
        const updatedService = await updateOrganizationService(
          requestOrganizationId,
          editingService.id,
          payload,
        );

        if (organizationIdRef.current !== requestOrganizationId) {
          return;
        }

        setServiceState((current) => ({
          ...current,
          services: current.services.map((service) =>
            service.id === updatedService.id ? updatedService : service,
          ),
        }));

        setSuccessMessage("Service details updated successfully.");
      } else {
        const createdService = await createOrganizationService(
          requestOrganizationId,
          payload,
        );

        if (organizationIdRef.current !== requestOrganizationId) {
          return;
        }

        setServiceState((current) => ({
          ...current,
          services: [...current.services, createdService],
        }));

        setSuccessMessage(
          "Service created. Configure its operating hours and counters before activation.",
        );
      }

      closeForm();
    } catch (error) {
      if (organizationIdRef.current === requestOrganizationId) {
        setFormError(error.message || "Unable to save the service.");

        if (Array.isArray(error.details)) {
          setFormErrors(error.details);
        }
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleStatusChange(service) {
    // Do not allow a status request to race with a refresh or form save.
    if (
      refreshLockRef.current ||
      submitLockRef.current ||
      statusLocksRef.current.has(service.id)
    ) {
      return;
    }

    const requestOrganizationId = organizationId;

    if (!requestOrganizationId) return;

    // Acquire synchronously before showing the confirmation dialog.
    statusLocksRef.current.add(service.id);

    setUpdatingServiceIds((current) => {
      const next = new Set(current);
      next.add(service.id);
      return next;
    });

    setStatusError(null);
    setSuccessMessage(null);

    const nextStatus = !service.isActive;

    try {
      if (
        service.isActive &&
        !window.confirm(
          `Deactivate "${service.name}"?\n\nThe service will become unavailable for new queue activity. Existing queue records and history will be preserved.`,
        )
      ) {
        return;
      }

      const updatedService = await updateOrganizationServiceStatus(
        requestOrganizationId,
        service.id,
        nextStatus,
      );

      if (organizationIdRef.current !== requestOrganizationId) {
        return;
      }

      setServiceState((current) => ({
        ...current,
        services: current.services.map((item) =>
          item.id === updatedService.id ? updatedService : item,
        ),
      }));

      setSuccessMessage(
        nextStatus
          ? `"${updatedService.name}" is now active.`
          : `"${updatedService.name}" has been deactivated. Existing records were preserved.`,
      );
    } catch (error) {
      if (organizationIdRef.current !== requestOrganizationId) {
        return;
      }

      if (
        error.code === "SERVICE_ACTIVATION_REQUIREMENTS_NOT_MET" &&
        Array.isArray(error.details?.requirements)
      ) {
        const missingRequirements = error.details.requirements.map(
          (requirement) =>
            ACTIVATION_REQUIREMENT_LABELS[requirement] ||
            requirement.replaceAll("_", " ").toLowerCase(),
        );

        setStatusError({
          title: "This service cannot be activated yet.",
          message: error.message,
          requirements: missingRequirements,
        });
      } else {
        setStatusError({
          title: "Unable to update service status.",
          message: error.message || "Please try again.",
          requirements: [],
        });
      }
    } finally {
      statusLocksRef.current.delete(service.id);

      setUpdatingServiceIds((current) => {
        const next = new Set(current);
        next.delete(service.id);
        return next;
      });
    }
  }

  async function handleRefresh() {
    if (
      !organizationId ||
      refreshLockRef.current ||
      submitLockRef.current ||
      statusLocksRef.current.size > 0
    ) {
      return;
    }

    refreshLockRef.current = true;

    const requestOrganizationId = organizationId;
    const requestId = ++refreshRequestIdRef.current;
    const controller = new AbortController();

    refreshControllerRef.current = controller;

    setServiceState((current) => ({
      ...current,
      loading: true,
      error: null,
    }));

    try {
      const services = await getOrganizationServices(
        requestOrganizationId,
        controller.signal,
      );

      if (
        controller.signal.aborted ||
        refreshRequestIdRef.current !== requestId ||
        organizationIdRef.current !== requestOrganizationId
      ) {
        return;
      }

      setServiceState({
        organizationId: requestOrganizationId,
        services,
        loading: false,
        error: null,
      });
    } catch (error) {
      if (
        !controller.signal.aborted &&
        refreshRequestIdRef.current === requestId &&
        organizationIdRef.current === requestOrganizationId
      ) {
        setServiceState((current) => ({
          ...current,
          loading: false,
          error: error.message || "Unable to load services.",
        }));
      }
    } finally {
      if (refreshRequestIdRef.current === requestId) {
        refreshLockRef.current = false;
        refreshControllerRef.current = null;

        if (
          organizationIdRef.current === requestOrganizationId &&
          controller.signal.aborted
        ) {
          setServiceState((current) => ({
            ...current,
            loading: false,
          }));
        }
      }
    }
  }

  if (overviewLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8">
        <p className="text-sm text-slate-500">Loading organization...</p>
      </div>
    );
  }

  if (overviewError || !organization) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <h1 className="font-semibold text-red-800">Organization unavailable</h1>

        <p className="mt-2 text-sm text-red-700">
          {overviewError || "Organization information could not be loaded."}
        </p>
      </div>
    );
  }

  if (membership?.role !== "OWNER") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
        <h1 className="font-semibold text-amber-900">Owner access required</h1>

        <p className="mt-2 text-sm text-amber-800">
          Only organization owners can manage services.
        </p>
      </div>
    );
  }

  if (organization.approvalStatus !== "APPROVED") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
        <h1 className="font-semibold text-amber-900">
          Organization approval pending
        </h1>

        <p className="mt-2 text-sm text-amber-800">
          Service management becomes available after your organization is
          approved.
        </p>
      </div>
    );
  }

  const servicesLoading =
    serviceState.organizationId !== organizationId || serviceState.loading;

  const anyStatusUpdating = updatingServiceIds.size > 0;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-blue-700">Workspace</p>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Services
          </h1>

          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Configure the services your organization provides to customers.
          </p>
        </div>

        <button
          type="button"
          onClick={showForm ? closeForm : openCreateForm}
          disabled={submitting}
          className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {showForm ? "Close form" : "Add service"}
        </button>
      </div>

      {successMessage && (
        <div
          className="flex items-start justify-between gap-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          role="status"
          aria-live="polite"
        >
          <p>{successMessage}</p>

          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            aria-label="Dismiss success message"
            className="shrink-0 rounded px-2 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            ✕
          </button>
        </div>
      )}

      {statusError && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 p-4"
          role="alert"
        >
          <h2 className="font-semibold text-red-800">{statusError.title}</h2>

          <p className="mt-1 text-sm text-red-700">{statusError.message}</p>

          {statusError.requirements.length > 0 && (
            <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-red-800">
              {statusError.requirements.map((requirement) => (
                <li key={requirement}>{requirement}</li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={() => setStatusError(null)}
            className="mt-3 text-sm font-semibold text-red-800 underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
        >
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingService ? "Edit service" : "Create a service"}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {editingService
                ? "Update the service configuration. Its current active status will not change."
                : "New services are created inactive and must be configured before activation."}
            </p>
          </div>

          {formError && (
            <div
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {formError}
            </div>
          )}

          {formErrors.length > 0 && (
            <ul
              className="list-inside list-disc space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {formErrors.map((error, index) => (
                <li key={`${index}-${error}`}>{error}</li>
              ))}
            </ul>
          )}

          <ServiceFormFields
            form={form}
            onChange={updateField}
            disabled={submitting}
          />

          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={closeForm}
              disabled={submitting}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? "Saving..."
                : editingService
                  ? "Save changes"
                  : "Create service"}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="font-semibold text-slate-900">All services</h2>

            <p className="mt-1 text-xs text-slate-500">
              {servicesLoading
                ? "Loading..."
                : `${serviceState.services.length} services`}
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={servicesLoading || submitting || anyStatusUpdating}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {servicesLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {servicesLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading services...
          </div>
        ) : serviceState.error ? (
          <div className="p-6" role="alert">
            <p className="text-sm text-red-700">{serviceState.error}</p>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={submitting || anyStatusUpdating}
              className="mt-3 text-sm font-semibold text-blue-700 hover:text-blue-800 disabled:opacity-50"
            >
              Try again
            </button>
          </div>
        ) : serviceState.services.length === 0 ? (
          <div className="p-10 text-center">
            <h3 className="font-semibold text-slate-900">No services yet</h3>

            <p className="mt-2 text-sm text-slate-500">
              Create your first service to start configuring your queue.
            </p>

            <button
              type="button"
              onClick={openCreateForm}
              disabled={submitting}
              className="mt-4 text-sm font-semibold text-blue-700 hover:text-blue-800 disabled:opacity-50"
            >
              Create your first service
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {serviceState.services.map((service) => {
              const isUpdating = updatingServiceIds.has(service.id);

              return (
                <article key={service.id} className="space-y-4 px-5 py-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="font-semibold text-slate-900">
                          {service.name}
                        </h3>

                        <StatusBadge active={service.isActive} />
                      </div>

                      <p className="mt-1 text-sm text-slate-500">
                        {service.description || "No description provided."}
                      </p>

                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span>Prefix: {service.tokenPrefix}</span>
                        <span>{service.baseDurationMinutes} min</span>
                        <span>Capacity: {service.maxQueueCapacity}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openEditForm(service)}
                        disabled={isUpdating || submitting || servicesLoading}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStatusChange(service)}
                        disabled={
                          isUpdating ||
                          submitting ||
                          servicesLoading ||
                          refreshLockRef.current
                        }
                        className={`rounded-lg px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          service.isActive
                            ? "border border-red-200 text-red-700 hover:bg-red-50"
                            : "bg-emerald-700 text-white hover:bg-emerald-800"
                        }`}
                      >
                        {isUpdating
                          ? "Updating..."
                          : service.isActive
                            ? "Deactivate"
                            : "Activate"}
                      </button>
                    </div>
                  </div>

                  {service.isActive && (
                    <p className="text-xs text-emerald-700">
                      This service is active.
                    </p>
                  )}

                  {!service.isActive && (
                    <p className="text-xs text-amber-700">
                      This service is inactive. Configure all seven operating
                      days and at least one active counter before activation.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export default ServicesPage;
