import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConsentForm } from "@/components/consent/ConsentForm";

const renderForm = (onSubmit = vi.fn()) => render(<ConsentForm onSubmit={onSubmit} />);

const submitButton = () => screen.getByRole("button", { name: "Request upload permission" });

const consentBox = () => screen.getByRole("checkbox");

describe("ConsentForm", () => {
  it("keeps submit disabled until the declaration is ticked", () => {
    renderForm();

    expect(submitButton()).toBeDisabled();

    fireEvent.click(consentBox());

    expect(submitButton()).toBeEnabled();
  });

  it("does not show an error while the user is still typing", () => {
    renderForm();

    fireEvent.input(screen.getByLabelText("Content title"), {
      target: { value: "a" },
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows every required-field message on submit and links it with aria-describedby", async () => {
    renderForm();

    fireEvent.click(consentBox());
    fireEvent.click(submitButton());

    expect(await screen.findByText("Enter a title (at least 5 characters).")).toBeInTheDocument();

    expect(
      screen.getByText("Describe the content and its purpose (at least 30 characters)."),
    ).toBeInTheDocument();

    expect(screen.getByText("Choose a category.")).toBeInTheDocument();
    expect(screen.getByText("Choose a content format.")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(4);

    expect(screen.getByLabelText("Content title")).toHaveAttribute("aria-describedby");
    expect(screen.getByLabelText("Description", { exact: false })).toHaveAttribute(
      "aria-describedby",
    );
    expect(screen.getByLabelText("Category")).toHaveAttribute("aria-describedby");
    expect(screen.getByLabelText("Content format")).toHaveAttribute("aria-describedby");
  });

  it("shows the consent message when the box is unticked after touching it", async () => {
    renderForm();

    fireEvent.click(consentBox());
    fireEvent.click(consentBox());
    fireEvent.blur(consentBox());

    expect(
      await screen.findByText("You must accept the consent declaration to continue."),
    ).toBeInTheDocument();
  });

  it("submits valid values without a faculty ID", async () => {
    const onSubmit = vi.fn();
    renderForm(onSubmit);

    fireEvent.input(screen.getByLabelText("Content title"), {
      target: { value: "Intro to Docker" },
    });

    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "Academic" },
    });

    fireEvent.change(screen.getByLabelText("Content format"), {
      target: { value: "video" },
    });

    fireEvent.input(screen.getByLabelText("Description", { exact: false }), {
      target: {
        value: "A 20 minute beginner walkthrough of containers.",
      },
    });

    fireEvent.click(consentBox());
    fireEvent.click(submitButton());

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      title: "Intro to Docker",
      category: "Academic",
      format: "video",
      description: "A 20 minute beginner walkthrough of containers.",
      consent: true,
    });
  });
});
