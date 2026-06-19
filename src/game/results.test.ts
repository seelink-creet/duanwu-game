import { describe, expect, it } from "vitest";
import { getEndlessTitleForTime } from "./results";

describe("endless titles", () => {
  it("maps survival time to configured title bands", () => {
    expect(getEndlessTitleForTime(0)).toBe("初试龙舟手");
    expect(getEndlessTitleForTime(30_000)).toBe("初试龙舟手");
    expect(getEndlessTitleForTime(31_000)).toBe("接福小能手");
    expect(getEndlessTitleForTime(61_000)).toBe("满福划桨手");
    expect(getEndlessTitleForTime(91_000)).toBe("端午破浪者");
    expect(getEndlessTitleForTime(120_001)).toBe("天选福舟王");
  });
});
