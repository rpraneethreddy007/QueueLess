import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";

import ServicesPage from "./ServicesPage.jsx";

import {
  createOrganizationService,
  getOrganizationServices,
  updateOrganizationService,
  updateOrganizationServiceStatus,
} from "../lib/api.js";

vi.mock("../lib/api.js", () => ({
  createOrganizationService: vi.fn(),
  getOrganizationServices: vi.fn(),
  updateOrganizationService: vi.fn(),
  updateOrganizationServiceStatus: vi.fn(),
}));

const ORGANIZATION = {
  id: "org-1",
  name: "Test Organization",
  approvalStatus: "APPROVED",
};

const SECOND_ORGANIZATION = {
  id: "org-2",
  name: "Second Organization",
  approvalStatus: "APPROVED",
};

const MEMBERSHIP = {
  role: "OWNER",
};

const SERVICE = {
  id: "service-1",
  organizationId: "org-1",
  name: "General Consultation",
  description: "General service",
  tokenPrefix: "GEN",
  baseDurationMinutes: 10,
  maxQueueCapacity: 50,
  isActive: false,
  allowCustomerCancel: true,
  publicDisplayEnabled: true,
  estimateEnabled: true,
  customerInstructions: "",
};

function deferredPromise() {
  let resolve;
  let reject;

  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

function TestDashboardLayout({ organization }) {
  return (
    <Outlet
      context={{
        organization,
        membership: MEMBERSHIP,
        loading: false,
        error: null,
      }}
    />
  );
}

function renderServicesPage(organization = ORGANIZATION) {
  function createTree(currentOrganization) {
    return (
      <MemoryRouter initialEntries={["/services"]}>
        <Routes>
          <Route
            element={<TestDashboardLayout organization={currentOrganization} />}
          >
            <Route path="/services" element={<ServicesPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
  }

  const result = render(createTree(organization));

  return {
    ...result,
    rerenderWithOrganization(nextOrganization) {
      result.rerender(createTree(nextOrganization));
    },
  };
}

function fillCreateForm(name = "New Service", prefix = "NEW") {
  fireEvent.click(
    screen.getByRole("button", {
      name: "Add service",
    }),
  );

  fireEvent.change(screen.getByLabelText(/Service name/), {
    target: { value: name },
  });

  fireEvent.change(screen.getByLabelText(/Token prefix/), {
    target: { value: prefix },
  });
}

function getServiceForm(submitButtonName) {
  const button = screen.getByRole("button", {
    name: submitButtonName,
  });

  const form = button.closest("form");

  expect(form).not.toBeNull();

  return form;
}

describe("ServicesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    getOrganizationServices.mockResolvedValue([SERVICE]);

    createOrganizationService.mockResolvedValue({
      ...SERVICE,
      id: "service-2",
      name: "New Service",
    });

    updateOrganizationService.mockResolvedValue({
      ...SERVICE,
      name: "Updated Service",
    });

    updateOrganizationServiceStatus.mockResolvedValue({
      ...SERVICE,
      isActive: true,
    });

    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  it("loads and displays the organization's services", async () => {
    renderServicesPage();

    expect(await screen.findByText("General Consultation")).toBeInTheDocument();

    expect(getOrganizationServices).toHaveBeenCalledTimes(1);

    expect(getOrganizationServices).toHaveBeenCalledWith(
      "org-1",
      expect.any(AbortSignal),
    );
  });

  it("sends only one status request when Activate is clicked repeatedly while pending", async () => {
    const pendingRequest = deferredPromise();

    updateOrganizationServiceStatus.mockReturnValue(pendingRequest.promise);

    renderServicesPage();

    const activateButton = await screen.findByRole("button", {
      name: "Activate",
    });

    fireEvent.click(activateButton);
    fireEvent.click(activateButton);

    expect(updateOrganizationServiceStatus).toHaveBeenCalledTimes(1);

    await act(async () => {
      pendingRequest.resolve({
        ...SERVICE,
        isActive: true,
      });

      await pendingRequest.promise;
    });

    expect(
      await screen.findByText('"General Consultation" is now active.'),
    ).toBeInTheDocument();
  });

  it("does not send a deactivation request when confirmation is cancelled", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);

    const activeService = {
      ...SERVICE,
      isActive: true,
    };

    getOrganizationServices.mockResolvedValue([activeService]);

    renderServicesPage();

    const deactivateButton = await screen.findByRole("button", {
      name: "Deactivate",
    });

    fireEvent.click(deactivateButton);

    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(updateOrganizationServiceStatus).not.toHaveBeenCalled();
  });

  it("sends only one create request when the form is submitted repeatedly while pending", async () => {
    const pendingRequest = deferredPromise();

    createOrganizationService.mockReturnValue(pendingRequest.promise);

    renderServicesPage();

    await screen.findByText("General Consultation");

    fillCreateForm();

    const form = getServiceForm("Create service");

    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(createOrganizationService).toHaveBeenCalledTimes(1);

    await act(async () => {
      pendingRequest.resolve({
        ...SERVICE,
        id: "service-2",
        name: "New Service",
      });

      await pendingRequest.promise;
    });

    expect(await screen.findByText(/Service created/)).toBeInTheDocument();
  });

  it("sends only one refresh request when refresh is triggered repeatedly while pending", async () => {
    const pendingRequest = deferredPromise();

    renderServicesPage();

    await screen.findByText("General Consultation");

    getOrganizationServices.mockReturnValueOnce(pendingRequest.promise);

    const refreshButton = screen.getByRole("button", {
      name: "Refresh",
    });

    fireEvent.click(refreshButton);
    fireEvent.click(refreshButton);

    // One initial load plus one refresh request.
    expect(getOrganizationServices).toHaveBeenCalledTimes(2);

    await act(async () => {
      pendingRequest.resolve([SERVICE]);
      await pendingRequest.promise;
    });

    expect(screen.getByText("General Consultation")).toBeInTheDocument();
  });

  it("displays activation requirements returned by the backend", async () => {
    const activationError = new Error("Service configuration is incomplete.");

    activationError.code = "SERVICE_ACTIVATION_REQUIREMENTS_NOT_MET";

    activationError.details = {
      requirements: [
        "SEVEN_OPERATING_DAYS_REQUIRED",
        "ACTIVE_COUNTER_REQUIRED",
      ],
    };

    updateOrganizationServiceStatus.mockRejectedValue(activationError);

    renderServicesPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Activate",
      }),
    );

    expect(
      await screen.findByText("This service cannot be activated yet."),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Configure operating hours for all seven days."),
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Create and activate at least one counter for this service.",
      ),
    ).toBeInTheDocument();
  });

  it("displays an error when the initial service request fails", async () => {
    getOrganizationServices.mockRejectedValue(
      new Error("Unable to connect to the server."),
    );

    renderServicesPage();

    expect(
      await screen.findByText("Unable to connect to the server."),
    ).toBeInTheDocument();
  });

  // Additional concurrency and recovery tests.

  it("sends only one update request when the edit form is submitted repeatedly while pending", async () => {
    const pendingRequest = deferredPromise();

    updateOrganizationService.mockReturnValue(pendingRequest.promise);

    renderServicesPage();

    await screen.findByText("General Consultation");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Edit",
      }),
    );

    fireEvent.change(screen.getByLabelText(/Service name/), {
      target: { value: "Updated Service" },
    });

    const form = getServiceForm("Save changes");

    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(updateOrganizationService).toHaveBeenCalledTimes(1);

    expect(updateOrganizationService).toHaveBeenCalledWith(
      "org-1",
      "service-1",
      expect.objectContaining({
        name: "Updated Service",
      }),
    );

    await act(async () => {
      pendingRequest.resolve({
        ...SERVICE,
        name: "Updated Service",
      });

      await pendingRequest.promise;
    });

    expect(
      await screen.findByText("Service details updated successfully."),
    ).toBeInTheDocument();
  });

  it("allows retrying service creation after the previous request fails", async () => {
    createOrganizationService
      .mockRejectedValueOnce(new Error("Temporary server error."))
      .mockResolvedValueOnce({
        ...SERVICE,
        id: "service-2",
        name: "New Service",
      });

    renderServicesPage();

    await screen.findByText("General Consultation");

    fillCreateForm();

    const form = getServiceForm("Create service");

    fireEvent.submit(form);

    expect(
      await screen.findByText("Temporary server error."),
    ).toBeInTheDocument();

    // The failed request must release the synchronous submission lock.
    fireEvent.submit(form);

    await waitFor(() => {
      expect(createOrganizationService).toHaveBeenCalledTimes(2);
    });

    expect(await screen.findByText(/Service created/)).toBeInTheDocument();
  });

  it("does not start a refresh while a service status update is pending", async () => {
    const pendingRequest = deferredPromise();

    updateOrganizationServiceStatus.mockReturnValue(pendingRequest.promise);

    renderServicesPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Activate",
      }),
    );

    const refreshButton = screen.getByRole("button", {
      name: "Refresh",
    });

    expect(refreshButton).toBeDisabled();

    fireEvent.click(refreshButton);

    // Only the initial service load should have happened.
    expect(getOrganizationServices).toHaveBeenCalledTimes(1);

    await act(async () => {
      pendingRequest.resolve({
        ...SERVICE,
        isActive: true,
      });

      await pendingRequest.promise;
    });
  });

  it("ignores an old organization's service response after switching organizations", async () => {
    const staleRequest = deferredPromise();

    const secondOrganizationService = {
      ...SERVICE,
      id: "service-2",
      organizationId: "org-2",
      name: "Second Organization Service",
    };

    getOrganizationServices
      .mockImplementationOnce(() => staleRequest.promise)
      .mockResolvedValueOnce([secondOrganizationService]);

    const view = renderServicesPage(ORGANIZATION);

    expect(getOrganizationServices).toHaveBeenCalledTimes(1);

    view.rerenderWithOrganization(SECOND_ORGANIZATION);

    expect(
      await screen.findByText("Second Organization Service"),
    ).toBeInTheDocument();

    expect(getOrganizationServices).toHaveBeenCalledTimes(2);

    expect(getOrganizationServices).toHaveBeenLastCalledWith(
      "org-2",
      expect.any(AbortSignal),
    );

    // Resolve the previous organization's request after the new one.
    await act(async () => {
      staleRequest.resolve([SERVICE]);
      await staleRequest.promise;
    });

    expect(screen.getByText("Second Organization Service")).toBeInTheDocument();

    expect(screen.queryByText("General Consultation")).not.toBeInTheDocument();
  });

  it("allows a new create request after the previous create request completes", async () => {
    createOrganizationService
      .mockResolvedValueOnce({
        ...SERVICE,
        id: "service-2",
        name: "First New Service",
      })
      .mockResolvedValueOnce({
        ...SERVICE,
        id: "service-3",
        name: "Second New Service",
      });

    renderServicesPage();

    await screen.findByText("General Consultation");

    // First request.
    fillCreateForm("First New Service", "ONE");

    fireEvent.submit(getServiceForm("Create service"));

    expect(await screen.findByText(/Service created/)).toBeInTheDocument();

    // The first form has closed, so opening it again starts a new operation.
    fillCreateForm("Second New Service", "TWO");

    fireEvent.submit(getServiceForm("Create service"));

    expect(await screen.findByText("Second New Service")).toBeInTheDocument();

    expect(createOrganizationService).toHaveBeenCalledTimes(2);
  });
});
