import { useState } from "react";
import { Link } from "react-router-dom";

import { applyForOrganization } from "../lib/api.js";

const initialForm = {
  name: "",
  category: "",
  description: "",
  addressText: "",
  contactEmail: "",
};

export default function OrganizationApplicationPage() {
  const [form, setForm] = useState(initialForm);

  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");

  const [submittedOrganization, setSubmittedOrganization] = useState(null);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    // Clear previous validation feedback when the user edits a field.
    setErrors([]);
    setErrorMessage("");
  }

  function validateForm() {
    const validationErrors = [];

    if (!form.name.trim()) {
      validationErrors.push("Organization name is required.");
    } else if (form.name.trim().length > 150) {
      validationErrors.push(
        "Organization name must not exceed 150 characters.",
      );
    }

    if (!form.category.trim()) {
      validationErrors.push("Organization category is required.");
    } else if (form.category.trim().length > 80) {
      validationErrors.push(
        "Organization category must not exceed 80 characters.",
      );
    }

    if (
      form.contactEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail.trim())
    ) {
      validationErrors.push("Enter a valid contact email address.");
    }

    return validationErrors;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setErrors([]);
    setErrorMessage("");

    const validationErrors = validateForm();

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);

    try {
      const response = await applyForOrganization({
        name: form.name.trim(),
        category: form.category.trim(),
        description: form.description.trim() || null,
        addressText: form.addressText.trim() || null,
        contactEmail: form.contactEmail.trim() || null,
      });

      // Store the returned organization to show its pending status.
      setSubmittedOrganization(response.data.organization);
    } catch (error) {
      if (error.code === "DUPLICATE_PENDING_APPLICATION") {
        setErrorMessage(
          "You already have an organization application awaiting review. You cannot submit another application until it has been reviewed.",
        );
      } else if (error.code === "ORGANIZATION_SLUG_CONFLICT") {
        setErrorMessage(
          "QueueLess could not generate a unique organization URL. Please try submitting again.",
        );
      } else if (error.code === "VALIDATION_ERROR") {
        const backendErrors = Array.isArray(error.details) ? error.details : [];

        setErrors(backendErrors.length > 0 ? backendErrors : [error.message]);
      } else {
        setErrorMessage(
          error.message ||
            "Unable to submit your application. Please try again.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  // Display confirmation after a successful application.
  if (submittedOrganization) {
    return (
      <main className="mx-auto min-h-[70vh] max-w-4xl px-5 py-16 sm:px-8">
        <section className="rounded-2xl border border-green-200 bg-white p-7 shadow-sm sm:p-10">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-2xl text-green-700">
            ✓
          </div>

          <p className="mt-6 text-sm font-bold uppercase tracking-widest text-green-700">
            Application submitted
          </p>

          <h1 className="mt-3 text-3xl font-bold text-slate-900">
            Your organization is awaiting approval.
          </h1>

          <p className="mt-4 leading-7 text-slate-600">
            Your application has been successfully submitted. A platform
            administrator must review it before the organization becomes
            publicly available.
          </p>

          <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h2 className="text-lg font-bold text-slate-900">
              {submittedOrganization.name}
            </h2>

            <p className="mt-2 text-sm text-slate-600">
              Category: {submittedOrganization.category}
            </p>

            <div className="mt-4">
              <span className="inline-flex rounded-full bg-amber-100 px-3 py-1.5 text-sm font-semibold text-amber-800">
                Pending approval
              </span>
            </div>
          </div>

          <Link
            to="/"
            className="mt-8 inline-flex rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700"
          >
            Back to homepage
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-5 py-12 sm:px-8 lg:py-16">
      <Link
        to="/"
        className="inline-flex text-sm font-semibold text-blue-600 transition hover:text-blue-700"
      >
        ← Back to homepage
      </Link>

      <section className="mt-8">
        <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
          Organization registration
        </p>

        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Register your organization
        </h1>

        <p className="mt-4 max-w-2xl leading-7 text-slate-600">
          Submit your organization details for review. Your organization will
          become publicly available only after a platform administrator approves
          the application.
        </p>
      </section>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-10 space-y-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9"
      >
        <div>
          <label
            htmlFor="organization-name"
            className="mb-2 block text-sm font-semibold text-slate-800"
          >
            Organization name
            <span className="ml-1 text-red-600">*</span>
          </label>

          <input
            id="organization-name"
            name="name"
            type="text"
            value={form.name}
            onChange={handleChange}
            maxLength={150}
            required
            disabled={submitting}
            placeholder="Enter organization name"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
          />

          <p className="mt-1 text-xs text-slate-500">Maximum 150 characters.</p>
        </div>

        <div>
          <label
            htmlFor="organization-category"
            className="mb-2 block text-sm font-semibold text-slate-800"
          >
            Organization category
            <span className="ml-1 text-red-600">*</span>
          </label>

          <input
            id="organization-category"
            name="category"
            type="text"
            value={form.category}
            onChange={handleChange}
            maxLength={80}
            required
            disabled={submitting}
            placeholder="e.g. Healthcare, Education, Banking"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
          />

          <p className="mt-1 text-xs text-slate-500">Maximum 80 characters.</p>
        </div>

        <div>
          <label
            htmlFor="organization-description"
            className="mb-2 block text-sm font-semibold text-slate-800"
          >
            Organization description
            <span className="ml-2 text-xs font-normal text-slate-500">
              Optional
            </span>
          </label>

          <textarea
            id="organization-description"
            name="description"
            value={form.description}
            onChange={handleChange}
            rows={4}
            disabled={submitting}
            placeholder="Briefly describe your organization and its services."
            className="w-full resize-y rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="organization-address"
            className="mb-2 block text-sm font-semibold text-slate-800"
          >
            Organization address
            <span className="ml-2 text-xs font-normal text-slate-500">
              Optional
            </span>
          </label>

          <textarea
            id="organization-address"
            name="addressText"
            value={form.addressText}
            onChange={handleChange}
            rows={3}
            disabled={submitting}
            placeholder="Enter the organization address."
            className="w-full resize-y rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="organization-contact-email"
            className="mb-2 block text-sm font-semibold text-slate-800"
          >
            Organization contact email
            <span className="ml-2 text-xs font-normal text-slate-500">
              Optional
            </span>
          </label>

          <input
            id="organization-contact-email"
            name="contactEmail"
            type="email"
            value={form.contactEmail}
            onChange={handleChange}
            maxLength={255}
            disabled={submitting}
            placeholder="contact@example.com"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
          />
        </div>

        {errors.length > 0 && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4"
          >
            <p className="font-semibold text-red-800">
              Please correct the following:
            </p>

            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700">
              {errors.map((error, index) => (
                <li key={`${index}-${error}`}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700"
          >
            {errorMessage}
          </div>
        )}

        <div className="border-t border-slate-100 pt-6">
          <p className="text-sm leading-6 text-slate-500">
            Submitting this form does not automatically approve your
            organization. It will be reviewed by a platform administrator.
          </p>

          <button
            type="submit"
            disabled={submitting}
            className="mt-6 w-full rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {submitting ? "Submitting application..." : "Submit application"}
          </button>
        </div>
      </form>
    </main>
  );
}
