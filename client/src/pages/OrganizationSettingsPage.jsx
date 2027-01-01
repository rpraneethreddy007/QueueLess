import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";

import { updateOrganizationProfile } from "../lib/api.js";


function getFormValues(organization) {
  return {
    name: organization.name || "",
    description: organization.description || "",
    category: organization.category || "",
    addressText: organization.addressText || "",
    contactEmail: organization.contactEmail || "",
    timezone: organization.timezone || "",
  };
}

function OrganizationSettingsForm({
  organization,
  refreshOrganization,
  readOnly = false,
}) {
  // The parent keys this component by organization ID. Therefore, its
  // initial form values always belong to the currently selected organization.
  const [form, setForm] = useState(() => getFormValues(organization));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [validationErrors, setValidationErrors] = useState([]);

  // Prevent an older request from updating this component after it unmounts
  // because the user switched to another organization.
  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;

    return () => {
      isMounted.current = false;
    };
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    setSaveError("");
    setSuccessMessage("");
    setValidationErrors([]);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) {
      return;
    }

    const submittedOrganizationId = organization.id;

    // Normalize optional fields before sending the update.
    const updates = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      category: form.category.trim(),
      addressText: form.addressText.trim() || null,
      contactEmail: form.contactEmail.trim().toLowerCase() || null,
      timezone: form.timezone.trim(),
    };

    setSaving(true);
    setSaveError("");
    setSuccessMessage("");
    setValidationErrors([]);

    try {
      await updateOrganizationProfile(submittedOrganizationId, updates);

      // The component may have unmounted while the request was running.
      if (!isMounted.current) {
        return;
      }

      setForm(updates);
      setSuccessMessage("Organization profile updated successfully.");

      try {
        await refreshOrganization();

        if (!isMounted.current) {
          return;
        }
      } catch {
        if (!isMounted.current) {
          return;
        }

        // The profile update succeeded. Do not report it as a failed save
        // just because the dashboard overview refresh failed.
        setSaveError(
          "Profile saved, but the dashboard overview could not be refreshed. Reload the page to see the latest organization details.",
        );
      }
    } catch (requestError) {
      if (!isMounted.current) {
        return;
      }

      setSaveError(
        requestError.message || "Unable to update the organization profile.",
      );

      if (Array.isArray(requestError.details)) {
        setValidationErrors(requestError.details);
      }
    } finally {
      if (isMounted.current) {
        setSaving(false);
      }
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-blue-700">
          ORGANIZATION MANAGEMENT
        </p>

        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Organization settings
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Manage the public profile information displayed for your organization.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
      >
        <div className="border-b border-slate-200 pb-5">
          <h2 className="text-lg font-semibold text-slate-900">
            Public organization profile
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            These details help customers identify and contact your organization.
          </p>
        </div>

        {saveError && (
          <div
            className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            role="alert"
          >
            <p>{saveError}</p>

            {validationErrors.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {validationErrors.map((message, index) => (
                  <li key={`${index}-${message}`}>{message}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {successMessage && (
          <p
            className="mt-5 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
            role="status"
          >
            {successMessage}
          </p>
        )}

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="organization-name"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Organization name
            </label>
            <input
              id="organization-name"
              name="name"
              type="text"
              required
              maxLength={150}
              value={form.name}
              onChange={handleChange}
              disabled={readOnly || saving}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="organization-category"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Category
            </label>
            <input
              id="organization-category"
              name="category"
              type="text"
              required
              maxLength={80}
              value={form.category}
              onChange={handleChange}
              disabled={readOnly || saving}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="organization-description"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Description
            </label>
            <textarea
              id="organization-description"
              name="description"
              rows={4}
              value={form.description}
              onChange={handleChange}
              disabled={readOnly || saving}
              className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
              placeholder="Describe the services your organization provides."
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="organization-address"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Address / location
            </label>
            <textarea
              id="organization-address"
              name="addressText"
              rows={2}
              value={form.addressText}
              onChange={handleChange}
              disabled={readOnly || saving}
              className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
              placeholder="Enter the organization location."
            />
          </div>

          <div>
            <label
              htmlFor="organization-contact-email"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Public contact email
            </label>
            <input
              id="organization-contact-email"
              name="contactEmail"
              type="email"
              maxLength={255}
              value={form.contactEmail}
              onChange={handleChange}
              disabled={readOnly || saving}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
              placeholder="contact@example.com"
            />
          </div>

          <div>
            <label
              htmlFor="organization-timezone"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Timezone
            </label>
            <input
              id="organization-timezone"
              name="timezone"
              type="text"
              required
              maxLength={80}
              value={form.timezone}
              onChange={handleChange}
              disabled={readOnly || saving}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
              placeholder="Asia/Kolkata"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Use an IANA timezone, for example Asia/Kolkata or
              America/New_York.
            </p>
          </div>
        </div>

        {!readOnly && (
          <div className="mt-7 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5">
            <button
              type="button"
              onClick={() => {
                setForm(getFormValues(organization));
                setSaveError("");
                setSuccessMessage("");
                setValidationErrors([]);
              }}
              disabled={saving}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Reset changes
            </button>

            <button
              type="submit"
              disabled={readOnly || saving}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}

function OrganizationSettingsPage() {
  const { organization, membership, loading, error, refreshOrganization } =
    useOutletContext();

  const isOwner = membership?.role === "OWNER";
  const isApproved = organization?.approvalStatus === "APPROVED";
  const canEdit = isOwner && isApproved;

  if (loading) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <p className="text-sm text-slate-600">
          Loading organization settings...
        </p>
      </section>
    );
  }

  if (error || !organization) {
    return (
      <section className="rounded-xl border border-red-200 bg-white p-6">
        <h1 className="text-xl font-bold text-slate-900">
          Organization settings unavailable
        </h1>
        <p className="mt-2 text-sm text-red-600" role="alert">
          {error || "Organization details could not be loaded."}
        </p>
      </section>
    );
  }

  if (!isOwner) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-bold text-slate-900">
          Organization settings unavailable
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Only organization owners can access organization settings.
        </p>
      </section>
    );
  }

    if (!canEdit) {
      return (
        <section className="space-y-6">
          <div>
            <p className="text-sm font-semibold text-blue-700">
              ORGANIZATION MANAGEMENT
            </p>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Organization settings
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Review your organization's public profile information.
            </p>
          </div>

          <div
            className="rounded-xl border border-amber-200 bg-amber-50 p-4"
            role="status"
          >
            <h2 className="font-semibold text-amber-900">
              Organization approval pending
            </h2>

            <p className="mt-1 text-sm leading-6 text-amber-800">
              You can review your organization details, but editing is disabled
              until your organization is approved.
            </p>
          </div>

          <OrganizationSettingsForm
            key={organization.id}
            organization={organization}
            refreshOrganization={refreshOrganization}
            readOnly
          />
        </section>
      );
    }

  return (
    <OrganizationSettingsForm
      key={organization.id}
      organization={organization}
      refreshOrganization={refreshOrganization}
    />
  );
}

export default OrganizationSettingsPage;
