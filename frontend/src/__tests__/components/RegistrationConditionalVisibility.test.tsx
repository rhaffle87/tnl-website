import { describe, expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { RegistrationForm } from "@/components/site/RegistrationForm";
import { renderWithProviders } from "@/__tests__/auth/test-utils";
import type { LabEvent } from "@/lib/types/types";

function makeEvent(form_fields: LabEvent["form_fields"]): LabEvent {
  return {
    id: "ev-cond",
    slug: "ev-cond",
    title: "Conditional Test",
    title_id: "Uji Kondisional",
    type: "event",
    description: "",
    description_id: "",
    status: "published",
    poster_urls: [],
    documentation: [],
    capacity: 20,
    price: 0,
    modules: [],
    contacts: [],
    form_fields,
    needs_review: false,
    issues: [],
    created_at: "",
    updated_at: "",
    version: 1,
    registration_state: "open",
  } as unknown as LabEvent;
}

describe("RegistrationForm conditional field visibility", () => {
  it("hides chained descendants when a parent controller becomes inactive and normalizes checkbox truthy values", () => {
    const event = makeEvent([
      { id: "c1", label: "Need hardware", type: "checkbox", required: false, options: [] },
      { id: "c2", label: "Hardware track", type: "select", required: false, options: ["RF", "Optical"], show_if_field: "Need hardware", show_if_value: "true" },
      { id: "c3", label: "Antenna detail", type: "text", required: false, options: [], show_if_field: "Hardware track", show_if_value: "RF" },
    ]);

    renderWithProviders(<RegistrationForm event={event} />);
    expect(screen.queryByTestId("registration-field-f_hardware-track")).not.toBeInTheDocument();
    expect(screen.queryByTestId("registration-field-f_antenna-detail")).not.toBeInTheDocument();

    // Checkbox uses "true"/"1"/"on"/"yes" equivalence matching backend TRUE_VALUES
    fireEvent.click(screen.getByTestId("registration-field-f_need-hardware"));
    const track = screen.getByTestId("registration-field-f_hardware-track");
    expect(track).toBeInTheDocument();

    fireEvent.change(track, { target: { value: "RF" } });
    expect(screen.getByTestId("registration-field-f_antenna-detail")).toBeInTheDocument();

    // Unchecking grandparent hides descendant even though child value remains "RF"
    fireEvent.click(screen.getByTestId("registration-field-f_need-hardware"));
    expect(screen.queryByTestId("registration-field-f_hardware-track")).not.toBeInTheDocument();
    expect(screen.queryByTestId("registration-field-f_antenna-detail")).not.toBeInTheDocument();
  });

  it("guards against conditional cycles without throwing", () => {
    const event = makeEvent([
      { id: "a", label: "Field A", type: "text", required: false, options: [], show_if_field: "Field B", show_if_value: "go" },
      { id: "b", label: "Field B", type: "text", required: false, options: [], show_if_field: "Field A", show_if_value: "go" },
    ]);

    renderWithProviders(<RegistrationForm event={event} />);
    expect(screen.queryByTestId("registration-field-f_field-a")).not.toBeInTheDocument();
    expect(screen.queryByTestId("registration-field-f_field-b")).not.toBeInTheDocument();
  });
});
