import { describe, expect, it } from "vitest";
import { formatResultTitleLines } from "./typography";

describe("result title typography", () => {
  it("breaks long result titles after punctuation", () => {
    expect(formatResultTitleLines("龙舟靠岸，福气已收")).toEqual(["龙舟靠岸，", "福气已收"]);
  });

  it("keeps short titles on one line", () => {
    expect(formatResultTitleLines("小福粽")).toEqual(["小福粽"]);
  });

  it("does not leave one or two characters alone after a punctuation break", () => {
    expect(formatResultTitleLines("本次接福完成，好")).toEqual(["本次接福完成，好"]);
    expect(formatResultTitleLines("本次接福完成，福到")).toEqual(["本次接福完成，福到"]);
  });
});
