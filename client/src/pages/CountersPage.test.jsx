import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import CountersPage from "./CountersPage.jsx";

import {
  createOrganizationServiceCounter,
  getOrganizationServiceCounters,
  getOrganizationServices,
  updateOrganizationServiceCounter,
  updateOrganizationServiceCounterStatus,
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
  createOrganizationServiceCounter: vi.fn(),
  getOrganizationServiceCounters: vi.fn(),
  getOrganizationServices: vi.fn(),
  updateOrganizationServiceCounter: vi.fn(),
  updateOrganizationServiceCounterStatus: vi.fn(),
}));

const service = {
  id: "service-1",
  name: "General Consultation",
};

const counter = {
  id: "counter-1",
  serviceId: "service-1",
  name: "Counter 1",
  assignedStaffUserId: "staff-1",
  assignedStaff: {
    id: "staff-1",
    fullName: "Alex Staff",
  },
  isActive: true,
};

function renderPage() {
  return render(
    <MemoryRouter>
      <CountersPage />
    </MemoryRouter>,
  );
}

async function loadPage({
  counters = [counter],
  availableStaff = [{ id: "staff-1", fullName: "Alex Staff" }],
} = {}) {
  getOrganizationServices.mockResolvedValue([service]);
  getOrganizationServiceCounters.mockResolvedValue({
    counters,
    availableStaff,
  });

  renderPage();

  await waitFor(() => {
    expect(getOrganizationServiceCounters).toHaveBeenCalledWith(
      "org-1",
      "service-1",
      expect.any(AbortSignal),
    );
  });

  if (counters.length > 0) {
    await screen.findByText(counters[0].name, { selector: "h3" });
  } else {
    await screen.findByText("No counters yet");
  }
}

describe("CountersPage", () => {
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
    mockOutletContext.error = null;

    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
  });

  it("loads services and counters", async () => {
    await loadPage();

    expect(getOrganizationServices).toHaveBeenCalledWith(
      "org-1",
      expect.any(AbortSignal),
    );

    expect(getOrganizationServiceCounters).toHaveBeenCalledWith(
      "org-1",
      "service-1",
      expect.any(AbortSignal),
    );

    expect(await screen.findByText("Counter 1")).toBeInTheDocument();
    expect(screen.getByText("Assigned to Alex Staff")).toBeInTheDocument();
  });

  it("shows an empty state when there are no counters", async () => {
    await loadPage({ counters: [] });

    expect(await screen.findByText("No counters yet")).toBeInTheDocument();
  });

  it("creates a counter", async () => {
    await loadPage({ counters: [] });

    createOrganizationServiceCounter.mockResolvedValue({
      id: "counter-2",
      serviceId: "service-1",
      name: "Counter 2",
      assignedStaffUserId: null,
      assignedStaff: null,
      isActive: true,
    });

    fireEvent.click(screen.getByRole("button", { name: "Add counter" }));
    fireEvent.change(screen.getByLabelText("Counter name *"), {
      target: { value: "Counter 2" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create counter" }));

    expect(
      await screen.findByText("Counter 2", { selector: "h3" }),
    ).toBeInTheDocument();

    expect(createOrganizationServiceCounter).toHaveBeenCalledWith(
      "org-1",
      "service-1",
      {
        name: "Counter 2",
        assignedStaffUserId: null,
      },
    );
  });

  it("prevents submission when the counter name is blank", async () => {
    await loadPage({ counters: [] });

    fireEvent.click(screen.getByRole("button", { name: "Add counter" }));

    const nameInput = screen.getByLabelText("Counter name *");

    expect(nameInput).toBeRequired();
    expect(nameInput).toBeInvalid();

    expect(createOrganizationServiceCounter).not.toHaveBeenCalled();
  });

  it("edits a counter and changes its staff assignment", async () => {
    await loadPage();

    updateOrganizationServiceCounter.mockResolvedValue({
      ...counter,
      assignedStaffUserId: "staff-2",
      assignedStaff: {
        id: "staff-2",
        fullName: "Sam Staff",
      },
    });

    getOrganizationServiceCounters.mockResolvedValue({
      counters: [counter],
      availableStaff: [
        { id: "staff-1", fullName: "Alex Staff" },
        { id: "staff-2", fullName: "Sam Staff" },
      ],
    });

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    fireEvent.change(screen.getByLabelText("Counter name *"), {
      target: { value: "Front Desk" },
    });

    fireEvent.change(screen.getByLabelText("Assign staff member"), {
      target: { value: "staff-1" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Counter updated successfully."),
    ).toBeInTheDocument();

    expect(updateOrganizationServiceCounter).toHaveBeenCalledWith(
      "org-1",
      "service-1",
      "counter-1",
      {
        name: "Front Desk",
        assignedStaffUserId: "staff-1",
      },
    );
  });

  it("deactivates a counter after confirmation", async () => {
    await loadPage();

    updateOrganizationServiceCounterStatus.mockResolvedValue({
      ...counter,
      isActive: false,
    });

    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));

    await waitFor(() => {
      expect(updateOrganizationServiceCounterStatus).toHaveBeenCalledWith(
        "org-1",
        "service-1",
        "counter-1",
        false,
      );
    });

    expect(
      await screen.findByText("Counter 1 has been deactivated."),
    ).toBeInTheDocument();
  });

  it("shows the backend conflict when a counter has an active ticket", async () => {
    await loadPage();

    updateOrganizationServiceCounterStatus.mockRejectedValue(
      new Error("Counter has a called or serving ticket."),
    );

    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Counter has a called or serving ticket.",
    );
  });

  it("does not allow staff members to manage counters", async () => {
    mockOutletContext.membership = {
      role: "STAFF",
    };

    renderPage();

    expect(
      await screen.findByText("Counter management unavailable"),
    ).toBeInTheDocument();

    expect(getOrganizationServices).not.toHaveBeenCalled();
  });

  it("does not allow an owner of a pending organization to manage counters", async () => {
    mockOutletContext.organization = {
      id: "org-1",
      approvalStatus: "PENDING_APPROVAL",
    };

    renderPage();

    expect(
      await screen.findByText("Counter management unavailable"),
    ).toBeInTheDocument();

    expect(getOrganizationServices).not.toHaveBeenCalled();
  });
});
