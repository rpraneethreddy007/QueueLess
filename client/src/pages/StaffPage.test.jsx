import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import StaffPage from "./StaffPage.jsx";

import {
  createOrganizationStaffInvitation,
  getOrganizationStaffInvitations,
  resendOrganizationStaffInvitation,
  revokeOrganizationStaffInvitation,
} from "../lib/api.js";

const { mockOutletContext } = vi.hoisted(() => ({
  mockOutletContext: {
    organization: {
      id: "org-1",
      approvalStatus: "APPROVED",
    },
    membership: {
      role: "OWNER",
    },
    loading: false,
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
  createOrganizationStaffInvitation: vi.fn(),
  getOrganizationStaffInvitations: vi.fn(),
  resendOrganizationStaffInvitation: vi.fn(),
  revokeOrganizationStaffInvitation: vi.fn(),
}));

const pendingInvitation = {
  id: "invitation-1",
  email: "alex@example.com",
  role: "STAFF",
  status: "PENDING",
  createdAt: "2026-12-01T10:00:00.000Z",
  expiresAt: "2026-12-08T10:00:00.000Z",
};

const expiredInvitation = {
  ...pendingInvitation,
  id: "invitation-2",
  email: "sam@example.com",
  status: "EXPIRED",
};

function renderPage() {
  return render(
    <MemoryRouter>
      <StaffPage />
    </MemoryRouter>,
  );
}

function createDeferredPromise() {
  let resolve;
  let reject;

  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

describe("StaffPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockOutletContext.organization = {
      id: "org-1",
      approvalStatus: "APPROVED",
    };

    mockOutletContext.membership = {
      role: "OWNER",
    };

    mockOutletContext.loading = false;

    getOrganizationStaffInvitations.mockResolvedValue([pendingInvitation]);

    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
  });

  it("loads invitations for the selected organization", async () => {
    renderPage();

    expect(await screen.findByText("alex@example.com")).toBeInTheDocument();

    expect(getOrganizationStaffInvitations).toHaveBeenCalledWith(
      "org-1",
      expect.any(AbortSignal),
    );
  });

  it("shows an empty state when there are no invitations", async () => {
    getOrganizationStaffInvitations.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText("No invitations yet")).toBeInTheDocument();
  });

  it("creates an invitation and displays the development URL", async () => {
    createOrganizationStaffInvitation.mockResolvedValue({
      invitation: {
        ...pendingInvitation,
        email: "newstaff@example.com",
      },
      developmentInviteUrl:
        "http://localhost:5173/invitations/accept?token=test-token",
    });

    renderPage();

    await screen.findByText("alex@example.com");

    fireEvent.change(screen.getByLabelText("Staff email address"), {
      target: { value: "  NewStaff@Example.com " },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create invitation" }));

    await screen.findByText("Invitation created for newstaff@example.com.");

    expect(createOrganizationStaffInvitation).toHaveBeenCalledWith(
      "org-1",
      "newstaff@example.com",
    );

    expect(screen.getByLabelText("Development invitation URL")).toHaveValue(
      "http://localhost:5173/invitations/accept?token=test-token",
    );
  });

  it("shows a validation error returned by the API", async () => {
    createOrganizationStaffInvitation.mockRejectedValue({
      code: "VALIDATION_ERROR",
      message: "Invalid input.",
    });

    renderPage();

    await screen.findByText("alex@example.com");

    fireEvent.change(screen.getByLabelText("Staff email address"), {
      target: { value: "invalid@example.com" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create invitation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a valid email address.",
    );
  });

  it("revokes a pending invitation after confirmation", async () => {
    revokeOrganizationStaffInvitation.mockResolvedValue({
      ...pendingInvitation,
      status: "REVOKED",
    });

    getOrganizationStaffInvitations
      .mockResolvedValueOnce([pendingInvitation])
      .mockResolvedValueOnce([{ ...pendingInvitation, status: "REVOKED" }]);

    renderPage();

    await screen.findByText("alex@example.com");

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));

    await screen.findByText("Invitation revoked successfully.");

    expect(window.confirm).toHaveBeenCalledWith(
      "Revoke this pending staff invitation?",
    );

    expect(revokeOrganizationStaffInvitation).toHaveBeenCalledWith(
      "org-1",
      "invitation-1",
    );
  });

  it("does not revoke an invitation when confirmation is cancelled", async () => {
    window.confirm.mockReturnValue(false);

    renderPage();

    await screen.findByText("alex@example.com");

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));

    expect(revokeOrganizationStaffInvitation).not.toHaveBeenCalled();
  });

  it("resends an expired invitation and displays its new development URL", async () => {
    resendOrganizationStaffInvitation.mockResolvedValue({
      invitation: {
        ...expiredInvitation,
        id: "invitation-3",
        status: "PENDING",
      },
      developmentInviteUrl:
        "http://localhost:5173/invitations/accept?token=new-token",
    });

    getOrganizationStaffInvitations
      .mockResolvedValueOnce([expiredInvitation])
      .mockResolvedValueOnce([
        {
          ...expiredInvitation,
          id: "invitation-3",
          status: "PENDING",
        },
      ]);

    renderPage();

    await screen.findByText("sam@example.com");

    fireEvent.click(screen.getByRole("button", { name: "Resend" }));

    await screen.findByText(
      "A new invitation was created for sam@example.com.",
    );

    expect(resendOrganizationStaffInvitation).toHaveBeenCalledWith(
      "org-1",
      "invitation-2",
    );

    expect(screen.getByLabelText("Development invitation URL")).toHaveValue(
      "http://localhost:5173/invitations/accept?token=new-token",
    );
  });

  it("does not show invitation controls to a staff member", () => {
    mockOutletContext.membership = {
      role: "STAFF",
    };

    renderPage();

    expect(
      screen.getByText("Staff management unavailable"),
    ).toBeInTheDocument();

    expect(createOrganizationStaffInvitation).not.toHaveBeenCalled();
    expect(getOrganizationStaffInvitations).not.toHaveBeenCalled();
  });

  it("does not show invitation controls for an unapproved organization", () => {
    mockOutletContext.organization = {
      id: "org-1",
      approvalStatus: "PENDING_APPROVAL",
    };

    renderPage();

    expect(
      screen.getByText("Staff management unavailable"),
    ).toBeInTheDocument();

    expect(getOrganizationStaffInvitations).not.toHaveBeenCalled();
  });

  it("shows an error and allows the owner to retry loading", async () => {
    getOrganizationStaffInvitations
      .mockRejectedValueOnce({
        code: "API_ERROR",
        message: "Unable to load invitations.",
      })
      .mockResolvedValueOnce([pendingInvitation]);

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load invitations.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findByText("alex@example.com")).toBeInTheDocument();

    expect(getOrganizationStaffInvitations).toHaveBeenCalledTimes(2);
  });

  it("does not display the previous organization's invitations while switching organizations", async () => {
    const firstRequest = createDeferredPromise();

    getOrganizationStaffInvitations
      .mockReturnValueOnce(firstRequest.promise)
      .mockResolvedValueOnce([
        {
          ...pendingInvitation,
          id: "org-2-invitation",
          email: "org2staff@example.com",
        },
      ]);

    const view = renderPage();

    await waitFor(() => {
      expect(getOrganizationStaffInvitations).toHaveBeenCalledWith(
        "org-1",
        expect.any(AbortSignal),
      );
    });

    mockOutletContext.organization = {
      id: "org-2",
      approvalStatus: "APPROVED",
    };

    view.rerender(
      <MemoryRouter>
        <StaffPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Loading invitations...")).toBeInTheDocument();

    expect(screen.queryByText("alex@example.com")).not.toBeInTheDocument();

    expect(
      await screen.findByText("org2staff@example.com"),
    ).toBeInTheDocument();

    // The old request completes after the new organization's request.
    // Its result must not replace the current organization's data.
    firstRequest.resolve([pendingInvitation]);

    await waitFor(() => {
      expect(screen.getByText("org2staff@example.com")).toBeInTheDocument();
    });

    expect(screen.queryByText("alex@example.com")).not.toBeInTheDocument();
  });
});
