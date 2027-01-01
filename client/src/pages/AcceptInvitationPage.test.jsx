import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import AcceptInvitationPage from "./AcceptInvitationPage.jsx";

import { acceptStaffInvitation } from "../lib/api.js";
import { useAuth } from "../context/useAuth.js";

vi.mock("../lib/api.js", () => ({
  acceptStaffInvitation: vi.fn(),
}));

vi.mock("../context/useAuth.js", () => ({
  useAuth: vi.fn(),
}));

const TOKEN = "a".repeat(64);

function LoginDestination() {
  const location = useLocation();

  return (
    <div>
      <h1>Login destination</h1>
      <p data-testid="return-path">
        {location.state?.from?.pathname}
        {location.state?.from?.search}
      </p>
    </div>
  );
}

function renderPage(path = `/invitations/accept?token=${TOKEN}`) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/invitations/accept" element={<AcceptInvitationPage />} />
        <Route path="/login" element={<LoginDestination />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AcceptInvitationPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      authError: null,
      user: {
        email: "alex@example.com",
      },
      refreshUser: vi.fn().mockResolvedValue({}),
    });

    acceptStaffInvitation.mockResolvedValue({});
  });

  it("redirects unauthenticated visitors to login and preserves the invitation URL", () => {
    useAuth.mockReturnValue({
      loading: false,
      isAuthenticated: false,
      authError: null,
      user: null,
      refreshUser: vi.fn(),
    });

    renderPage();

    expect(
      screen.getByRole("heading", { name: "Login destination" }),
    ).toBeInTheDocument();

    expect(screen.getByTestId("return-path")).toHaveTextContent(
      `/invitations/accept?token=${TOKEN}`,
    );

    expect(acceptStaffInvitation).not.toHaveBeenCalled();
  });

  it("waits for authentication restoration", () => {
    useAuth.mockReturnValue({
      loading: true,
      isAuthenticated: false,
      authError: null,
      user: null,
      refreshUser: vi.fn(),
    });

    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking your session...",
    );

    expect(acceptStaffInvitation).not.toHaveBeenCalled();
  });

  it("accepts an invitation and refreshes the user's memberships", async () => {
    const refreshUser = vi.fn().mockResolvedValue({});

    useAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      authError: null,
      user: { email: "alex@example.com" },
      refreshUser,
    });

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));

    expect(
      await screen.findByRole("heading", { name: "Invitation accepted" }),
    ).toBeInTheDocument();

    expect(acceptStaffInvitation).toHaveBeenCalledWith(TOKEN);
    expect(refreshUser).toHaveBeenCalledTimes(1);
  });

  it("does not claim acceptance failed if membership refresh fails", async () => {
    useAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      authError: null,
      user: { email: "alex@example.com" },
      refreshUser: vi.fn().mockRejectedValue(new Error("Refresh failed")),
    });

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));

    expect(
      await screen.findByRole("heading", { name: "Invitation accepted" }),
    ).toBeInTheDocument();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your invitation was accepted, but your account information could not be refreshed.",
    );
  });

  it.each([
    ["INVITATION_INVALID", "This invitation link is invalid."],
    ["INVITATION_EXPIRED", "This invitation has expired."],
    ["INVITATION_REVOKED", "This invitation was revoked"],
    [
      "INVITATION_ALREADY_ACCEPTED",
      "This invitation has already been accepted.",
    ],
    ["INVITATION_EMAIL_MISMATCH", "different email address"],
    ["ORGANIZATION_NOT_APPROVED", "has not been approved yet"],
    ["ORGANIZATION_NOT_FOUND", "no longer available"],
    ["USER_ALREADY_ORGANIZATION_MEMBER", "already an active member"],
    ["OWNER_MEMBERSHIP_EXISTS", "already has an owner role"],
  ])("displays the appropriate message for %s", async (code, expectedText) => {
    acceptStaffInvitation.mockRejectedValue({
      code,
      message: "Backend error",
    });

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(expectedText);
  });

  it("rejects a malformed invitation token before calling the API", () => {
    renderPage("/invitations/accept?token=invalid-token");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "missing a valid token or is malformed",
    );

    expect(acceptStaffInvitation).not.toHaveBeenCalled();
  });

  it("does not submit when the authentication context reports an error", () => {
    useAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      authError: "Authentication service unavailable.",
      user: { email: "alex@example.com" },
      refreshUser: vi.fn(),
    });

    renderPage();

    expect(
      screen.getByRole("button", { name: "Accept invitation" }),
    ).toBeDisabled();

    expect(acceptStaffInvitation).not.toHaveBeenCalled();
  });
});
