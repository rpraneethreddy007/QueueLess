import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import VerifyEmailPage from "./VerifyEmailPage.jsx";

import { resendUserVerification, verifyUserEmail } from "../lib/api.js";

vi.mock("../lib/api.js", () => ({
  resendUserVerification: vi.fn(),
  verifyUserEmail: vi.fn(),
}));

function renderPage(path = "/verify-email?token=valid-token") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/login" element={<h1>Login destination</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("VerifyEmailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    verifyUserEmail.mockResolvedValue({});
    resendUserVerification.mockResolvedValue({});
  });

  it("shows the verification action when a token exists", () => {
    renderPage();

    expect(
      screen.getByRole("button", { name: "Verify email" }),
    ).toBeInTheDocument();
  });

  it("verifies the supplied token", async () => {
    renderPage("/verify-email?token=verification-token");

    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));

    expect(
      await screen.findByRole("heading", { name: "Email verified" }),
    ).toBeInTheDocument();

    expect(verifyUserEmail).toHaveBeenCalledWith("verification-token");
  });

  it("shows an error when the verification token is invalid or expired", async () => {
    verifyUserEmail.mockRejectedValue({
      code: "INVALID_OR_EXPIRED_TOKEN",
      message: "Invalid or expired verification token.",
    });

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid or expired verification token.",
    );

    expect(
      screen.getByRole("button", {
        name: "Request another verification link",
      }),
    ).toBeInTheDocument();
  });

  it("does not submit verification when the token is missing", () => {
    renderPage("/verify-email");

    expect(verifyUserEmail).not.toHaveBeenCalled();

    expect(
      screen.getByRole("button", {
        name: "Request another verification link",
      }),
    ).toBeInTheDocument();
  });

  it("requests another verification link", async () => {
    renderPage("/verify-email");

    fireEvent.change(screen.getByLabelText("Registration email"), {
      target: { value: "  ALEX@EXAMPLE.COM " },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Request another verification link",
      }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "a new link has been requested",
    );

    expect(resendUserVerification).toHaveBeenCalledWith("alex@example.com");
  });

  it("shows resend API errors", async () => {
    resendUserVerification.mockRejectedValue({
      message: "Email service is unavailable.",
    });

    renderPage("/verify-email");

    fireEvent.change(screen.getByLabelText("Registration email"), {
      target: { value: "alex@example.com" },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Request another verification link",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email service is unavailable.",
    );
  });
});
