import { render, screen } from "@testing-library/react";
import { App } from "./App";
import { EditorContext, type Editor } from "./state/editor";
import { projectFixture } from "./test/fixtures";

vi.mock("./Workspace", () => ({ Workspace: () => <h1>Festival</h1> }));
vi.mock("./start/StartScreen", () => ({ StartScreen: () => <h1>Start</h1> }));

test("a new screen starts at its title, but the first load leaves focus alone", () => {
  const at = (over: Partial<Editor>) => (
    <EditorContext value={{ project: null, connection: "ok", notice: null, ...over } as Editor}><App /></EditorContext>
  );
  const view = render(at({ connection: "checking" }));
  view.rerender(at({}));
  expect(document.body).toHaveFocus();
  view.rerender(at({ project: projectFixture() }));
  expect(screen.getByRole("heading", { name: "Festival" })).toHaveFocus();
  view.rerender(at({}));
  expect(screen.getByRole("heading", { name: "Start" })).toHaveFocus();
});
