import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import RegisterPage from "./RegisterPage.jsx";
import { registerUser } from "../lib/api.js";

vi.mock("../lib/api.js", () => ({
  registerUser: vi.fn(),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <RegisterPage />
    </MemoryRouter>,
  );
}

function fillRegistrationForm({
  fullName = "Alex Smith",
  email = "alex@example.com",
  password = "StrongPassword123",
  confirmPassword = password,
} = {}) {
  fireEvent.change(screen.getByLabelText("Full name"), {
    target: { value: fullName },
  });

  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: email },
  });

  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });

  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: confirmPassword },
  });
}

describe("RegisterPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    registerUser.mockResolvedValue({});
  });

  it("renders the registration form", () => {
    renderPage();

    expect(screen.getByLabelText("Full name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm password")).toBeInTheDocument();
  });

  it("submits normalized registration details", async () => {
    renderPage();

    fillRegistrationForm({
      fullName: "  Alex Smith  ",
      email: "  ALEX@EXAMPLE.COM ",
    });

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByRole("heading", { name: "Verify your email" }),
    ).toBeInTheDocument();

    expect(registerUser).toHaveBeenCalledWith(
      "Alex Smith",
      "alex@example.com",
      "StrongPassword123",
    );
  });

  it("rejects passwords shorter than 12 characters", () => {
    renderPage();

    fillRegistrationForm({
      password: "short",
      confirmPassword: "short",
    });

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Password must contain at least 12 characters.",
    );
    expect(registerUser).not.toHaveBeenCalled();
  });

  it("rejects passwords that exceed 72 UTF-8 bytes", () => {
    renderPage();

    const longPassword = "a".repeat(73);

    fillRegistrationForm({
      password: longPassword,
      confirmPassword: longPassword,
    });

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Password must not exceed 72 UTF-8 bytes.",
    );
    expect(registerUser).not.toHaveBeenCalled();
  });

  it("rejects mismatched passwords", () => {
    renderPage();

    fillRegistrationForm({
      password: "StrongPassword123",
      confirmPassword: "DifferentPassword123",
    });

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Passwords do not match.",
    );
    expect(registerUser).not.toHaveBeenCalled();
  });

  it("displays an API registration error", async () => {
    registerUser.mockRejectedValue({
      message: "Email address is already registered.",
    });

    renderPage();
    fillRegistrationForm();

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email address is already registered.",
    );
  });

  it("explains that the original invitation link must be reopened", async () => {
    renderPage();
    fillRegistrationForm();

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByText(/keep the original staff invitation link/i),
    ).toBeInTheDocument();
  });
});
