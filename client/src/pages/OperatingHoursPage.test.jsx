import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import OperatingHoursPage from "./OperatingHoursPage.jsx";

import {
  getOrganizationServices,
  getOrganizationServiceOperatingHours,
  updateOrganizationServiceOperatingHours,
} from "../lib/api.js";

const { mockOutletContext } = vi.hoisted(() => ({
  mockOutletContext: {
    organization: {
      id: "org-1",
      approvalStatus: "APPROVED",
      timezone: "Asia/Kolkata",
    },
    membership: {
      role: "OWNER",
    },
    loading: false,
    error: null,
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
  getOrganizationServices: vi.fn(),
  getOrganizationServiceOperatingHours: vi.fn(),
  updateOrganizationServiceOperatingHours: vi.fn(),
}));

const service = {
  id: "service-1",
  name: "General Consultation",
};

function configuredDays() {
  return [
    { dayOfWeek: 0, isClosed: true, opensAt: null, closesAt: null },
    { dayOfWeek: 1, isClosed: false, opensAt: "09:00", closesAt: "17:00" },
    { dayOfWeek: 2, isClosed: false, opensAt: "09:00", closesAt: "17:00" },
    { dayOfWeek: 3, isClosed: false, opensAt: "09:00", closesAt: "17:00" },
    { dayOfWeek: 4, isClosed: false, opensAt: "09:00", closesAt: "17:00" },
    { dayOfWeek: 5, isClosed: false, opensAt: "09:00", closesAt: "17:00" },
    { dayOfWeek: 6, isClosed: true, opensAt: null, closesAt: null },
  ];
}

function renderPage() {
  return render(
    <MemoryRouter>
      <OperatingHoursPage />
    </MemoryRouter>,
  );
}

async function loadPage(days = configuredDays()) {
  getOrganizationServices.mockResolvedValue([service]);

  getOrganizationServiceOperatingHours.mockResolvedValue({
    serviceId: service.id,
    days,
  });

  renderPage();

  if (days.length === 0) {
    await screen.findByLabelText("Monday closed");

    expect(screen.getAllByText("Closed all day")).toHaveLength(7);
  } else {
    await screen.findByLabelText("Monday opens at");
  }
}

describe("OperatingHoursPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockOutletContext.organization = {
      id: "org-1",
      approvalStatus: "APPROVED",
      timezone: "Asia/Kolkata",
    };
    mockOutletContext.membership = { role: "OWNER" };
    mockOutletContext.loading = false;
    mockOutletContext.error = null;
  });

  it("loads services and the selected service operating hours", async () => {
    await loadPage();

    expect(getOrganizationServices).toHaveBeenCalledWith(
      "org-1",
      expect.any(AbortSignal),
    );

    expect(getOrganizationServiceOperatingHours).toHaveBeenCalledWith(
      "org-1",
      "service-1",
      expect.any(AbortSignal),
    );

    expect(screen.getByLabelText("Monday opens at")).toHaveValue("09:00");
    expect(screen.getByLabelText("Monday closes at")).toHaveValue("17:00");
  });

  it("shows the configured organization timezone", async () => {
    await loadPage();

    expect(screen.getByText(/Asia\/Kolkata/)).toBeInTheDocument();
  });

  it("initializes an unconfigured service with all days closed", async () => {
    await loadPage([]);

    expect(screen.getByLabelText("Sunday closed")).toBeChecked();
    expect(screen.getByLabelText("Monday closed")).toBeChecked();
    expect(screen.getByLabelText("Saturday closed")).toBeChecked();
  });

  it("saves all seven days using the expected API payload", async () => {
    await loadPage();

    updateOrganizationServiceOperatingHours.mockResolvedValue({
      serviceId: "service-1",
      days: configuredDays(),
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Save operating hours" }),
    );

    await screen.findByText("Operating hours saved successfully.");

    expect(updateOrganizationServiceOperatingHours).toHaveBeenCalledWith(
      "org-1",
      "service-1",
      { days: configuredDays() },
    );
  });

  it("prevents saving when closing time is earlier than opening time", async () => {
    await loadPage();

    fireEvent.change(screen.getByLabelText("Monday opens at"), {
      target: { value: "18:00" },
    });

    fireEvent.change(screen.getByLabelText("Monday closes at"), {
      target: { value: "09:00" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Save operating hours" }),
    );

    expect(
      await screen.findByText(
        "Correct the highlighted operating hours before saving.",
      ),
    ).toBeInTheDocument();

    expect(updateOrganizationServiceOperatingHours).not.toHaveBeenCalled();
  });

  it("sends null times when a day is marked closed", async () => {
    await loadPage();

    updateOrganizationServiceOperatingHours.mockResolvedValue({
      serviceId: "service-1",
      days: configuredDays(),
    });

    fireEvent.click(screen.getByLabelText("Monday closed"));

    fireEvent.click(
      screen.getByRole("button", { name: "Save operating hours" }),
    );

    await waitFor(() => {
      expect(updateOrganizationServiceOperatingHours).toHaveBeenCalled();
    });

    const payload = updateOrganizationServiceOperatingHours.mock.calls[0][2];

    expect(payload.days[1]).toEqual({
      dayOfWeek: 1,
      isClosed: true,
      opensAt: null,
      closesAt: null,
    });
  });

  it("does not allow staff to manage operating hours", async () => {
    mockOutletContext.membership = { role: "STAFF" };

    renderPage();

    expect(
      await screen.findByText("Operating-hours management unavailable"),
    ).toBeInTheDocument();

    expect(getOrganizationServices).not.toHaveBeenCalled();
  });

  it("does not allow an owner of a pending organization to manage hours", async () => {
    mockOutletContext.organization = {
      id: "org-1",
      approvalStatus: "PENDING_APPROVAL",
      timezone: "Asia/Kolkata",
    };

    renderPage();

    expect(
      await screen.findByText("Operating-hours management unavailable"),
    ).toBeInTheDocument();

    expect(getOrganizationServices).not.toHaveBeenCalled();
  });

  it("shows an API error when saving fails", async () => {
    await loadPage();

    updateOrganizationServiceOperatingHours.mockRejectedValue(
      new Error("Unable to save operating hours."),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Save operating hours" }),
    );

    expect(
      await screen.findByText("Unable to save operating hours."),
    ).toBeInTheDocument();
  });
});
