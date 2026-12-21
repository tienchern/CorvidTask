import { describe, expect, it } from "vitest";
import {
  buildNotionPropertyPayload,
  extractNotionPageFields,
} from "@/lib/notion/adapter";

describe("Schema-Agnostic Notion Adapter", () => {
  it("extracts normalized quest fields from custom Notion property_map", () => {
    const page = {
      id: "page-abc-123",
      url: "https://notion.so/page-abc-123",
      last_edited_time: "2026-12-13T15:00:00.000Z",
      properties: {
        "Assignment Name": {
          type: "title",
          title: [{ plain_text: "Compiler Project Part 2" }],
        },
        Deadline: {
          type: "date",
          date: { start: "2026-12-20" },
        },
        Progress: {
          type: "status",
          status: { name: "Shipped" },
        },
        Courses: {
          type: "multi_select",
          multi_select: [{ name: "CS441" }, { name: "Urgent" }],
        },
      },
    };

    const extracted = extractNotionPageFields(
      page,
      {
        title: "Assignment Name",
        due_date: "Deadline",
        status: "Progress",
        status_type: "status",
        done_values: ["Shipped", "Done"],
        tags: "Courses",
      },
      {
        quest_type: "main",
        tags: ["school"],
      }
    );

    expect(extracted.title).toBe("Compiler Project Part 2");
    expect(extracted.dueAt).toBe("2026-12-20T23:59:59.000Z");
    expect(extracted.isDone).toBe(true);
    expect(extracted.questType).toBe("main");
    expect(extracted.tags).toEqual(["school", "CS441", "Urgent"]);
  });

  it("builds checkbox and select property payloads for two-way push", () => {
    const checkboxPayload = buildNotionPropertyPayload(
      { title: "Buy Groceries", isDone: true },
      {
        title: "Task",
        status: "Completed",
        status_type: "checkbox",
      }
    );

    expect(checkboxPayload).toEqual({
      Task: { title: [{ text: { content: "Buy Groceries" } }] },
      Completed: { checkbox: true },
    });

    const selectPayload = buildNotionPropertyPayload(
      { isDone: false },
      {
        title: "Name",
        status: "Stage",
        status_type: "select",
        active_value: "In Progress",
        done_value: "Finished",
      }
    );

    expect(selectPayload).toEqual({
      Stage: { select: { name: "In Progress" } },
    });
  });

  it("supports empty-string property names for extraction and two-way push", () => {
    const page = {
      id: "page-empty-status",
      properties: {
        Name: {
          type: "title",
          title: [{ plain_text: "Empty Header Task" }],
        },
        "": {
          type: "select",
          select: { name: "✓" },
        },
      },
    };

    const extracted = extractNotionPageFields(page, {
      title: "Name",
      status: "",
      status_type: "select",
      done_values: ["✓"],
    });

    expect(extracted.title).toBe("Empty Header Task");
    expect(extracted.rawStatus).toBe("✓");
    expect(extracted.isDone).toBe(true);

    const pushPayload = buildNotionPropertyPayload(
      { isDone: true },
      {
        title: "Name",
        status: "",
        status_type: "select",
        done_values: ["✓"],
        done_value: "✓",
      }
    );

    expect(pushPayload).toEqual({
      "": { select: { name: "✓" } },
    });
  });

  it("detects archived/trashed pages, extracts Course relations, and auto-tags assignment exams as boss", () => {
    const midtermPage = {
      id: "page-midterm-1",
      archived: false,
      in_trash: false,
      properties: {
        Name: {
          type: "title",
          title: [{ plain_text: "CS 101 Midterm 1" }],
        },
        Course: {
          type: "relation",
          relation: [{ id: "course-page-1" }],
        },
        Category: {
          type: "select",
          select: { name: "Algorithms" },
        },
        Archived: {
          type: "checkbox",
          checkbox: true,
        },
      },
    };

    const extracted = extractNotionPageFields(
      midtermPage,
      {
        title: "Name",
        tags: "Category",
      },
      { quest_type: "main" },
      "Assignments"
    );

    expect(extracted.questType).toBe("boss");
    expect(extracted.isArchived).toBe(true);
    expect(extracted.relationPageIds).toEqual(["course-page-1"]);
    expect(extracted.tags).toEqual(["Algorithms"]);

    const examplePage = {
      id: "page-example-1",
      properties: {
        Name: {
          type: "title",
          title: [{ plain_text: "Read example notes" }],
        },
      },
    };

    const extractedNonExam = extractNotionPageFields(
      examplePage,
      { title: "Name" },
      { quest_type: "main" },
      "Assignments"
    );
    expect(extractedNonExam.questType).toBe("main");
  });

  it("maps isArchived to a checkbox property only when archived is mapped", () => {
    expect(
      buildNotionPropertyPayload(
        { isArchived: true },
        { title: "Name", archived: "Archived" }
      )
    ).toEqual({
      Archived: { checkbox: true },
    });

    expect(
      buildNotionPropertyPayload({ isArchived: true }, { title: "Name" })
    ).toEqual({});
  });
});
