import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import OrganizationSettingsPage from "./OrganizationSettingsPage.jsx";

import { updateOrganizationProfile } from "../lib/api.js";

const { mockOutletContext } = vi.hoisted(() => ({
  mockOutletContext: {
    organization: {
      id: "org-1",
      name: "QueueLess Clinic",
      category: "Healthcare",
      description: "A clinic providing general consultations.",
      addressText: "Mangalagiri",
      contactEmail: "contact@example.com",
      timezone: "Asia/Kolkata",
      approvalStatus: "APPROVED",
    },
    membership: {
      role: "OWNER",
    },
    loading: false,
    error: null,
    refreshOrganization: vi.fn(),
  },
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    useOutletContext: () => mockOutletContext,
  };
});

vi.mock("../lib/api.js", () => ({
  updateOrganizationProfile: vi.fn(),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <OrganizationSettingsPage />
    </MemoryRouter>,
  );
}

describe("OrganizationSettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockOutletContext.organization = {
      id: "org-1",
      name: "QueueLess Clinic",
      category: "Healthcare",
      description: "A clinic providing general consultations.",
      addressText: "Mangalagiri",
      contactEmail: "contact@example.com",
      timezone: "Asia/Kolkata",
      approvalStatus: "APPROVED",
    };

    mockOutletContext.membership = {
      role: "OWNER",
    };

    mockOutletContext.loading = false;
    mockOutletContext.error = null;
    mockOutletContext.refreshOrganization = vi.fn();
  });

  it("loads the existing organization profile", () => {
    renderPage();

    expect(screen.getByLabelText("Organization name")).toHaveValue(
      "QueueLess Clinic",
    );

    expect(screen.getByLabelText("Category")).toHaveValue("Healthcare");

    expect(screen.getByLabelText("Description")).toHaveValue(
      "A clinic providing general consultations.",
    );

    expect(screen.getByLabelText("Address / location")).toHaveValue(
      "Mangalagiri",
    );

    expect(screen.getByLabelText("Public contact email")).toHaveValue(
      "contact@example.com",
    );

    expect(screen.getByLabelText("Timezone")).toHaveValue("Asia/Kolkata");
  });

  it("updates the profile using exactly the six supported fields", async () => {
    updateOrganizationProfile.mockResolvedValue({
      ...mockOutletContext.organization,
      name: "Updated Clinic",
    });

    renderPage();

    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "  Updated Clinic  " },
    });

    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: " Updated description " },
    });

    fireEvent.change(screen.getByLabelText("Public contact email"), {
      target: { value: " CONTACT@EXAMPLE.COM " },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await screen.findByText("Organization profile updated successfully.");

    expect(updateOrganizationProfile).toHaveBeenCalledWith("org-1", {
      name: "Updated Clinic",
      description: "Updated description",
      category: "Healthcare",
      addressText: "Mangalagiri",
      contactEmail: "contact@example.com",
      timezone: "Asia/Kolkata",
    });
  });

  it("refreshes the dashboard overview after a successful save", async () => {
    updateOrganizationProfile.mockResolvedValue({
      ...mockOutletContext.organization,
      name: "Updated Clinic",
    });

    renderPage();

    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "Updated Clinic" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(mockOutletContext.refreshOrganization).toHaveBeenCalledTimes(1);
    });
  });

  it("shows a warning when the profile saves but overview refresh fails", async () => {
    updateOrganizationProfile.mockResolvedValue({
      ...mockOutletContext.organization,
      name: "Updated Clinic",
    });

    mockOutletContext.refreshOrganization.mockRejectedValue(
      new Error("Overview refresh failed"),
    );

    renderPage();

    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "Updated Clinic" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText(
        "Profile saved, but the dashboard overview could not be refreshed. Reload the page to see the latest organization details.",
      ),
    ).toBeInTheDocument();

    expect(updateOrganizationProfile).toHaveBeenCalledTimes(1);
  });

  it("does not allow staff to edit organization settings", () => {
    mockOutletContext.membership = {
      role: "STAFF",
    };

    renderPage();

    expect(
      screen.getByText("Organization settings unavailable"),
    ).toBeInTheDocument();

    expect(updateOrganizationProfile).not.toHaveBeenCalled();
  });

  it("shows pending organization details as read-only", () => {
    mockOutletContext.organization = {
      ...mockOutletContext.organization,
      approvalStatus: "PENDING_APPROVAL",
    };

    renderPage();

    expect(
      screen.getByText("Organization approval pending"),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Organization name")).toBeDisabled();

    expect(
      screen.queryByRole("button", { name: "Save changes" }),
    ).not.toBeInTheDocument();
  });

  it("shows a loading state while organization details load", () => {
    mockOutletContext.loading = true;

    renderPage();

    expect(
      screen.getByText("Loading organization settings..."),
    ).toBeInTheDocument();
  });

  it("shows an error when organization details cannot load", () => {
    mockOutletContext.error = "Unable to load organization.";

    renderPage();

    expect(
      screen.getByText("Unable to load organization."),
    ).toBeInTheDocument();
  });

  it("shows backend validation errors", async () => {
    const requestError = new Error("Please correct the organization details.");
    requestError.details = [
      "Enter a valid IANA time zone.",
      "Enter a valid contact email address.",
    ];

    updateOrganizationProfile.mockRejectedValue(requestError);

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Enter a valid IANA time zone."),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Enter a valid contact email address."),
    ).toBeInTheDocument();
  });

  it("shows API errors when the update request fails", async () => {
    updateOrganizationProfile.mockRejectedValue(
      new Error("Unable to update organization."),
    );

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Unable to update organization."),
    ).toBeInTheDocument();
  });

  it("resets unsaved changes to the loaded organization values", () => {
    renderPage();

    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "Temporary name" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Reset changes" }));

    expect(screen.getByLabelText("Organization name")).toHaveValue(
      "QueueLess Clinic",
    );
  });
});
