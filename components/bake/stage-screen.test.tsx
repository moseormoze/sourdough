import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { StageScreen } from "./stage-screen";
import { getStage } from "@/lib/data/stages";
import { getStageKnowledge } from "@/lib/data/stage-knowledge";
import { routerMock } from "../../vitest.setup";
import { strings } from "@/lib/strings";
import type { ActiveBake } from "@/lib/types/active-bake";

function makeApi() {
  return {
    commitTo: vi.fn(),
    advanceSubStep: vi.fn(),
    startTimer: vi.fn(),
    setTimerRemaining: vi.fn(),
    pauseTimer: vi.fn(),
    resumeTimer: vi.fn(),
    resetTimer: vi.fn(),
    setDoughTemp: vi.fn(),
  };
}

function makeBake(currentStage: number, overrides: Partial<ActiveBake> = {}): ActiveBake {
  return {
    id: "ab",
    recipe: {
      id: "r",
      name: "כפרי",
      flour: { white: 80, wholeWheat: 20, rye: 0, speltWhite: 0, speltWhole: 0, other: 0 },
      hydration: 75,
      salt: 2,
      levain: 20,
      flourWeightGrams: 500,
      kitchenTemp: 25,
      inclusions: [],
      createdAt: 1,
      updatedAt: 1,
    },
    startedAt: 1,
    currentStage,
    stageStartedAt: 1,
    observationChecks: {},
    subStep: 0,
    timerStartedAt: null,
    timerElapsedSeconds: 0,
    timerDurationSeconds: null,
    bakingMethod: "closed-vessel",
    feedAt: null,
    peakAt: null,
    feedRatio: 2 as const,
    retardHours: 12,
    doughTempC: null,
    ...overrides,
  };
}

beforeEach(() => {
  routerMock.push.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("StageScreen — basic stage", () => {
  it("renders briefing, instructions, and checklist", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    expect(screen.getByText(stage.briefing.heading)).toBeInTheDocument();
    expect(screen.getByText(stage.todo!.steps[0]!)).toBeInTheDocument();
    expect(screen.getByText(stage.checks![0]!)).toBeInTheDocument();
  });

  it("stage 1 substitutes placeholder tokens with bolded gram values", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    // Recipe 500g flour, 20% levain → 100g levain total at 1:2:2 → 20g starter + 40g water
    const bold20 = screen.getAllByText(/^20g$/);
    expect(bold20.length).toBeGreaterThanOrEqual(1);
    bold20.forEach((el) => {
      expect(el.tagName).toBe("STRONG");
      expect(el).toHaveClass("font-semibold");
    });
  });

  it("stage 1 step 3 shows the levain flour breakdown by recipe blend", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    // levainFlour=40g at 80/20 blend → 32g white + 8g wholeWheat
    expect(screen.getByText("32g").tagName).toBe("STRONG");
    expect(screen.getByText("8g").tagName).toBe("STRONG");
    expect(screen.getAllByText(/קמח לבן/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/קמח מלא/).length).toBeGreaterThan(0);
  });

  it("stage 1 renders both disclosures (briefing + todo note)", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    // feedRatio=2 → "1:2:2"
    expect(screen.getByText(/יחס האכלה: 1:2:2 \(סטארטר:קמח:מים\)/)).toBeInTheDocument();
    expect(screen.getByText(/הקמח של השאור כלול/)).toBeInTheDocument();
  });

  it("stage 2 renders the flour breakdown by type (80/20 blend → two bolded entries)", () => {
    const stage = getStage(2)!;
    render(<StageScreen stage={stage} activeBake={makeBake(2)} api={makeApi()} />);
    // 500g flour, 20% levain, 1:2:2 ratio → levainFlour=40g, starterFlour=10g
    // mixFlour = 500 - 40 - 10 = 450g at 80/20 → 360g white + 90g wholeWheat
    expect(screen.getByText("360g").tagName).toBe("STRONG");
    expect(screen.getByText("90g").tagName).toBe("STRONG");
    expect(screen.getByText(/קמח לבן/)).toBeInTheDocument();
    expect(screen.getByText(/קמח מלא/)).toBeInTheDocument();
  });

  it("stage 2 renders the compact pilot path without the old AI image", () => {
    const stage = getStage(2)!;
    render(<StageScreen stage={stage} activeBake={makeBake(2)} api={makeApi()} />);

    expect(screen.getByRole("region", { name: "מטרת השלב" })).toBeInTheDocument();
    expect(screen.queryByText(/עכשיו עוברים ללישה ומוסיפים את השאור/)).not.toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("stage 3 renders salt as a bolded number", () => {
    const stage = getStage(3)!;
    render(<StageScreen stage={stage} activeBake={makeBake(3)} api={makeApi()} />);
    // salt = 10g
    expect(screen.getByText(/^10g$/).tagName).toBe("STRONG");
  });

  it("stages 4+ do NOT show the stage-1 disclosures", () => {
    const stage = getStage(4)!;
    render(<StageScreen stage={stage} activeBake={makeBake(4)} api={makeApi()} />);
    expect(screen.queryByText(/יחס האכלה:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/הקמח של השאור כלול/)).not.toBeInTheDocument();
  });

  it("stage 1 shows a levain timer based on feed ratio and kitchen temp", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    expect(screen.getByTestId("bake-timer-card")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: strings.bake.bakeTimer.start }),
    ).toBeInTheDocument();
  });

  it("carries no autolyse hint onto stages that have no approved copy yet", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    expect(
      screen.queryByText(strings.bake.autolyseTimer.idleHint),
    ).not.toBeInTheDocument();
  });

  it("stage 1 checklist has title 'מתי להמשיך לשלב הבא'", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    expect(screen.getByText("מתי להמשיך לשלב הבא")).toBeInTheDocument();
  });

  it("stage 2 checklist has title 'מתי להמשיך לשלב הבא'", () => {
    const stage = getStage(2)!;
    render(<StageScreen stage={stage} activeBake={makeBake(2)} api={makeApi()} />);
    expect(screen.getByText("מתי להמשיך לשלב הבא")).toBeInTheDocument();
  });

  it("stage 1 check reads 'לפחות הוכפל בנפח'", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    expect(screen.getByText("השאור לפחות הוכפל בנפח")).toBeInTheDocument();
  });

  it("stage 2 does NOT show the generic levain timer", () => {
    const stage = getStage(2)!;
    render(<StageScreen stage={stage} activeBake={makeBake(2)} api={makeApi()} />);
    expect(screen.queryByRole("button", { name: "התחל טיימר" })).not.toBeInTheDocument();
  });

  it("stage 2 shows the configurable Autolysis timer", () => {
    const stage = getStage(2)!;
    const api = makeApi();
    render(<StageScreen stage={stage} activeBake={makeBake(2)} api={api} />);

    fireEvent.click(screen.getByRole("button", { name: "הפעל טיימר" }));
    const dialog = screen.getByRole("dialog", { name: "בחירת זמן" });
    fireEvent.click(within(dialog).getByRole("button", { name: "הפעל טיימר" }));
    expect(api.startTimer).toHaveBeenCalledWith(45 * 60);
  });

  it("does not show the Autolysis timer on other stages", () => {
    const stage = getStage(3)!;
    render(<StageScreen stage={stage} activeBake={makeBake(3)} api={makeApi()} />);
    expect(
      screen.queryByRole("button", { name: "הפעל טיימר" })
    ).not.toBeInTheDocument();
  });

  it("primary action moves to next stage", () => {
    const stage = getStage(1)!;
    const api = makeApi();
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={api} />);
    fireEvent.click(screen.getByRole("button", { name: /הבא — אוטוליזה/ }));
    expect(api.commitTo).toHaveBeenCalledWith(2);
    expect(routerMock.push).toHaveBeenCalledWith("/bake/stage/2");
  });

  it("does NOT show back button on stage 1", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    expect(
      screen.queryByRole("button", { name: /^חזרה$/ })
    ).not.toBeInTheDocument();
  });

  // T1 (feature 27): back is a peek, so it navigates without mutating the bake.
  // It used to call advanceTo(n-1), which reset the timer fields and silently
  // destroyed a running timer.
  it("back button navigates without mutating the bake", () => {
    const stage = getStage(3)!;
    const api = makeApi();
    render(<StageScreen stage={stage} activeBake={makeBake(3)} api={api} />);
    fireEvent.click(screen.getByRole("button", { name: /^חזרה$/ }));
    expect(routerMock.push).toHaveBeenCalledWith("/bake/stage/2");
    // commitTo clears the timer fields; back must never route through it.
    expect(api.commitTo).not.toHaveBeenCalled();
  });

  // The bake has one timer, owned by currentStage. A stage being re-read must
  // not paint that countdown as its own — it would show the wrong remaining
  // time and its pause button would control a wait it doesn't own.
  it("a stage being re-read renders no timer of its own", () => {
    const bake = makeBake(4, {
      timerStartedAt: Date.now() - 300_000,
      timerElapsedSeconds: 0,
      timerDurationSeconds: 1800,
    });
    // viewing stage 2 (autolyse) while the bake is on stage 4
    render(<StageScreen stage={getStage(2)!} activeBake={bake} api={makeApi()} />);
    expect(screen.queryByTestId("bake-timer-card")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "השהה" })).not.toBeInTheDocument();
  });

  it("the owning stage still renders its timer", () => {
    const bake = makeBake(2, {
      timerStartedAt: Date.now() - 300_000,
      timerElapsedSeconds: 0,
      timerDurationSeconds: 1800,
    });
    render(<StageScreen stage={getStage(2)!} activeBake={bake} api={makeApi()} />);
    expect(screen.getByTestId("bake-timer-card")).toBeInTheDocument();
  });

  it("back button does not touch a running timer", () => {
    const stage = getStage(4)!;
    const api = makeApi();
    const bake = makeBake(4, {
      timerStartedAt: Date.now(),
      timerElapsedSeconds: 0,
      timerDurationSeconds: 1800,
    });
    render(<StageScreen stage={stage} activeBake={bake} api={api} />);
    fireEvent.click(screen.getByRole("button", { name: /^חזרה$/ }));
    expect(api.commitTo).not.toHaveBeenCalled();
    expect(api.resetTimer).not.toHaveBeenCalled();
    expect(api.pauseTimer).not.toHaveBeenCalled();
  });
});

describe("StageScreen — stage knowledge pilot", () => {
  it("applies the redesign only to the autolyse stage", () => {
    const { rerender } = render(
      <StageScreen stage={getStage(2)!} activeBake={makeBake(2)} api={makeApi()} />,
    );
    expect(screen.getByTestId("autolyse-redesign-pilot")).toBeInTheDocument();

    rerender(
      <StageScreen stage={getStage(3)!} activeBake={makeBake(3)} api={makeApi()} />,
    );
    expect(screen.queryByTestId("autolyse-redesign-pilot")).not.toBeInTheDocument();
  });

  it("shows the single guide trigger only on stage 2", () => {
    const { rerender } = render(
      <StageScreen stage={getStage(1)!} activeBake={makeBake(1)} api={makeApi()} />,
    );
    expect(screen.queryByRole("button", { name: "הסבר על אוטוליזה" })).not.toBeInTheDocument();

    rerender(
      <StageScreen stage={getStage(2)!} activeBake={makeBake(2)} api={makeApi()} />,
    );
    expect(screen.getByRole("button", { name: "הסבר על אוטוליזה" })).toBeInTheDocument();
    expect(screen.queryByText("שאלות נפוצות")).not.toBeInTheDocument();
    expect(screen.queryByText("משהו לא מסתדר?")).not.toBeInTheDocument();

    rerender(
      <StageScreen stage={getStage(3)!} activeBake={makeBake(3)} api={makeApi()} />,
    );
    expect(screen.queryByRole("button", { name: "הסבר על אוטוליזה" })).not.toBeInTheDocument();
  });

  it("places calibration between the locked instructions and the timer", () => {
    render(
      <StageScreen stage={getStage(2)!} activeBake={makeBake(2)} api={makeApi()} />,
    );

    const instructions = screen.getByRole("heading", { name: "מה לעשות" }).closest("section");
    const calibration = screen.getByTestId("autolyse-calibration");
    const timer = screen.getByRole("heading", { name: "טיימר" }).closest("section");

    expect(instructions).not.toBeNull();
    expect(timer).not.toBeNull();
    expect(
      instructions!.compareDocumentPosition(calibration) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      calibration.compareDocumentPosition(timer!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText("מיד אחרי הערבוב – הבצק עדיין גס ולא אחיד.")).toBeInTheDocument();
    expect(
      screen.getByText("אחרי המנוחה – הבצק מחובר יותר ונמתח בקלות רבה יותר."),
    ).toBeInTheDocument();
  });

  it("separates the initial mix check from the end-of-rest decision cues", () => {
    render(
      <StageScreen stage={getStage(2)!} activeBake={makeBake(2)} api={makeApi()} />,
    );

    const calibration = screen.getByTestId("autolyse-calibration");
    const readiness = screen.getByRole("region", { name: "מתי להמשיך לשלב הבא" });

    expect(within(calibration).getByText("אין כיסי קמח יבש")).toBeInTheDocument();
    expect(within(readiness).queryByText("אין כיסי קמח יבש")).not.toBeInTheDocument();
    expect(
      within(readiness).getByText("הבצק רך ונמתח מעט יותר בקלות"),
    ).toBeInTheDocument();
    expect(
      within(readiness).getByText("המרקם נראה מעט אחיד יותר, אבל עדיין יכול להיות גס ודביק"),
    ).toBeInTheDocument();
  });

  it("keeps stage chrome outside the first content card when the baker returns", () => {
    render(
      <StageScreen
        stage={getStage(2)!}
        activeBake={makeBake(2, {
          timerDurationSeconds: 45 * 60,
          timerElapsedSeconds: 60,
        })}
        api={makeApi()}
      />,
    );

    expect(screen.queryByTestId("autolyse-reentry-cue")).not.toBeInTheDocument();
    const page = screen.getByTestId("autolyse-redesign-pilot");
    const stageHeader = screen.getByTestId("autolyse-stage-header");
    const purposeCard = screen.getByTestId("autolyse-purpose-card");

    expect(page).toHaveAttribute(
      "data-colorway",
      "ambient-gradient",
    );
    expect(stageHeader).toHaveAttribute("data-surface", "none");
    expect(within(stageHeader).getByText("/12")).toBeInTheDocument();
    expect(within(stageHeader).getByRole("button", { name: "פתח טיימליין" })).toBeInTheDocument();
    expect(within(stageHeader).getByRole("heading", { name: "אוטוליזה" })).toBeInTheDocument();
    expect(purposeCard).toHaveAttribute(
      "data-surface",
      "glass",
    );
    expect(within(purposeCard).getByRole("heading", { name: "מטרת השלב" })).toBeInTheDocument();
    expect(within(purposeCard).queryByText("/12")).not.toBeInTheDocument();
    expect(screen.getByTestId("autolyse-instructions-surface")).toHaveAttribute(
      "data-surface",
      "glass",
    );
    const timer = screen.getByTestId("bake-timer");
    expect(within(timer).getByRole("heading", { name: "טיימר" })).toBeInTheDocument();
    expect(within(timer).getByRole("status")).toHaveTextContent("הטיימר מושהה");
    expect(within(timer).getByText("44:00")).toHaveAttribute("dir", "ltr");
  });

  it("keeps finished state in the page card and readiness criteria neutral", () => {
    render(
      <StageScreen
        stage={getStage(2)!}
        activeBake={makeBake(2, {
          timerDurationSeconds: 45 * 60,
          timerElapsedSeconds: 45 * 60,
        })}
        api={makeApi()}
      />,
    );

    expect(screen.queryByTestId("autolyse-reentry-cue")).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("bake-timer")).getByRole("heading", { name: "טיימר" }),
    ).toBeInTheDocument();
    expect(within(screen.getByTestId("bake-timer")).getByRole("status")).toHaveTextContent(
      "הטיימר הסתיים",
    );
    expect(screen.getByRole("region", { name: "מתי להמשיך לשלב הבא" })).not.toHaveClass(
      "border-sage/60",
    );
    expect(screen.getByText(/עכשיו עוברים ללישה ומוסיפים את השאור/)).toBeInTheDocument();
  });

  it("owns one autolyse clock and stops it when the timer finishes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-03T10:00:00Z"));
    const setIntervalSpy = vi.spyOn(window, "setInterval");

    render(
      <StageScreen
        stage={getStage(2)!}
        activeBake={makeBake(2, {
          timerDurationSeconds: 2,
          timerStartedAt: Date.now(),
        })}
        api={makeApi()}
      />,
    );

    expect(setIntervalSpy).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(2_000); });
    expect(screen.getByTestId("bake-timer")).toHaveAttribute("data-state", "finished");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps Next secondary and asks for confirmation before the timer finishes", () => {
    const api = makeApi();
    render(
      <StageScreen
        stage={getStage(2)!}
        activeBake={makeBake(2, {
          timerDurationSeconds: 45 * 60,
          timerElapsedSeconds: 60,
        })}
        api={api}
      />,
    );

    const next = screen.getByRole("button", { name: /^הבא$/ });
    expect(next).toHaveAttribute("data-priority", "secondary");
    expect(next).toHaveClass("flex-1");
    expect(next).toHaveClass("bg-[#292A28]");
    expect(screen.getByRole("button", { name: /^חזרה$/ })).toHaveClass(
      "hover:!bg-ink/[0.04]",
    );
    fireEvent.click(next);

    expect(api.commitTo).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "אוטוליזה" });
    expect(dialog).toHaveAttribute("data-variant", "pilot");
    expect(within(dialog).getByTestId("autolyse-advance-status")).toHaveAttribute(
      "data-surface",
      "inset",
    );
    expect(within(dialog).getByText("הטיימר מושהה")).toBeInTheDocument();
    expect(within(dialog).getByText("44:00")).toHaveAttribute("dir", "ltr");
    expect(within(dialog).queryByText(/עכשיו עוברים/)).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /^הבא$/ })).toHaveClass("bg-[#292A28]");
    fireEvent.click(within(dialog).getByRole("button", { name: /^ביטול$/ }));
    expect(api.commitTo).not.toHaveBeenCalled();

    fireEvent.click(next);
    const reopenedDialog = screen.getByRole("dialog", { name: "אוטוליזה" });
    fireEvent.click(within(reopenedDialog).getByRole("button", { name: /^הבא$/ }));
    expect(api.commitTo).toHaveBeenCalledWith(3);
    expect(routerMock.push).toHaveBeenCalledWith("/bake/stage/3");
  });

  it("advances directly after the timer finishes without implying the dough was verified", () => {
    const api = makeApi();
    render(
      <StageScreen
        stage={getStage(2)!}
        activeBake={makeBake(2, {
          timerDurationSeconds: 45 * 60,
          timerElapsedSeconds: 45 * 60,
        })}
        api={api}
      />,
    );

    const next = screen.getByRole("button", { name: /^הבא$/ });
    expect(next).toHaveAttribute("data-priority", "secondary");
    expect(next).toHaveClass("flex-1");
    fireEvent.click(next);

    expect(api.commitTo).toHaveBeenCalledWith(3);
    expect(screen.queryByRole("dialog", { name: "אוטוליזה" })).not.toBeInTheDocument();
  });

  it("opens one deep guide without changing bake or timer actions", () => {
    const api = makeApi();
    const activeBake = makeBake(2, {
      timerDurationSeconds: 45 * 60,
      timerElapsedSeconds: 120,
    });
    render(<StageScreen stage={getStage(2)!} activeBake={activeBake} api={api} />);
    const trigger = screen.getByRole("button", { name: "הסבר על אוטוליזה" });

    fireEvent.pointerDown(trigger, { pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerUp(trigger, { pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.click(trigger, { detail: 1 });

    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "להבין את הבצק" })).toBeInTheDocument();
    expect(activeBake.currentStage).toBe(2);
    expect(api.commitTo).not.toHaveBeenCalled();
    expect(api.startTimer).not.toHaveBeenCalled();
    expect(api.pauseTimer).not.toHaveBeenCalled();
    expect(api.resumeTimer).not.toHaveBeenCalled();
    expect(api.resetTimer).not.toHaveBeenCalled();
    expect(api.setTimerRemaining).not.toHaveBeenCalled();
  });

  it("keeps sheet content through exit and then returns focus to its trigger", async () => {
    render(
      <StageScreen stage={getStage(2)!} activeBake={makeBake(2)} api={makeApi()} />,
    );
    const trigger = screen.getByRole("button", { name: "הסבר על אוטוליזה" });
    trigger.focus();
    fireEvent.click(trigger, { detail: 0 });

    fireEvent.click(screen.getByRole("button", { name: "סגור" }));
    expect(
      screen.getByText(/המטרה בשלב הזה היא לא לפתח את הבצק עד הסוף/),
    ).toBeInTheDocument();

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument(), {
      timeout: 500,
    });
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps all existing stage-2 main-path copy unchanged", () => {
    const stage = getStage(2)!;
    expect(stage.briefing).toEqual({
      heading: "מטרת השלב",
      blurb:
        "לתת לקמח לספוג את המים ולהתחיל להתארגן, כדי שהערבוב בשלב הבא יהיה קל ואחיד יותר.",
      takeaways: [],
    });
    expect(stage.todo?.steps).toEqual([
      "שקלו {mixFlourBreakdown} לקערה גדולה.",
      "הוסיפו {autolyseWaterGrams} מים. שקלו בנפרד {saltReserveWaterGrams} מים ושמרו לשלב הבא.",
      "ערבבו ביד או בכף רק עד שכל הקמח רטוב ואין כיסים יבשים. לא לשים; הבצק אמור להישאר גס.",
      "כסו את הקערה במכסה, מגבת לחה או ניילון נצמד, כדי שפני הבצק לא יתייבשו, והניחו בטמפרטורת החדר 30–60 דקות.",
    ]);
    expect(stage.checks).toEqual([
      "אין כיסי קמח יבש",
      "הבצק רך ונמתח מעט יותר בקלות",
      "המרקם נראה מעט אחיד יותר, אבל עדיין יכול להיות גס ודביק",
    ]);
    expect(stage.transition).toBe(
      "עכשיו עוברים ללישה ומוסיפים את השאור, המלח והמים ששמרתם — אין זמן המתנה נוסף.",
    );
  });
});

describe("StageScreen — redesigned composition (wave 6 shell)", () => {
  it("moves the ambient canvas to the page wrapper and drops the F26 blur blobs", () => {
    const { container } = render(
      <StageScreen stage={getStage(2)!} activeBake={makeBake(2)} api={makeApi()} />,
    );
    const main = screen.getByRole("main");
    expect(main.parentElement!.className).toContain("bg-[linear-gradient(160deg,");
    expect(main.className).not.toContain("bg-[linear-gradient(160deg,");
    expect(container.querySelectorAll(".blur-3xl").length).toBe(0);
  });

  it("leaves the stage title plain on the canvas — charcoal is not title chrome", () => {
    render(<StageScreen stage={getStage(4)!} activeBake={makeBake(4)} api={makeApi()} />);
    const title = screen.getByTestId("stage-title");

    expect(title).not.toHaveAttribute("data-surface", "charcoal");
    expect(title.className).not.toContain("bg-[#292A28]");
    const heading = within(title).getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent("תסיסה ראשונית");
    expect(heading.className).toContain("text-ink");
    // the duration eyebrow is informational — tonal inset, never accent-filled
    const eyebrow = within(title).getByTestId("stage-title-eyebrow");
    expect(eyebrow.className).toContain("bg-ink/[0.04]");
    expect(eyebrow.className).not.toContain("accent");
  });

  it("keeps a single charcoal surface per stage — the running timer only", () => {
    const { container } = render(
      <StageScreen
        stage={getStage(2)!}
        activeBake={makeBake(2, { timerDurationSeconds: 45 * 60, timerElapsedSeconds: 60 })}
        api={makeApi()}
      />,
    );
    const charcoal = container.querySelectorAll('[data-surface="charcoal"]');
    expect(charcoal.length).toBe(1);
    expect(charcoal[0]!.querySelector("h1")).toBeNull();
  });

  it("shows no charcoal surface at all on a stage without a timer", () => {
    const { container } = render(
      <StageScreen stage={getStage(3)!} activeBake={makeBake(3)} api={makeApi()} />,
    );
    expect(container.querySelectorAll('[data-surface="charcoal"]').length).toBe(0);
    expect(screen.getByTestId("stage-title")).toBeInTheDocument();
  });

  it("renders the running timer digits huge, mono and white on charcoal", () => {
    render(
      <StageScreen
        stage={getStage(2)!}
        activeBake={makeBake(2, { timerDurationSeconds: 45 * 60, timerElapsedSeconds: 60 })}
        api={makeApi()}
      />,
    );
    const card = screen.getByTestId("bake-timer-card");
    expect(card).toHaveAttribute("data-surface", "charcoal");
    const digits = within(card).getByText("44:00");
    expect(digits.className).toContain("font-mono");
    expect(digits.className).toContain("text-display-lg");
    // main sub-action on charcoal = white fill, charcoal text
    const control = within(card).getByRole("button", {
      name: strings.bake.bakeTimer.resume,
    });
    expect(control.className).toContain("bg-paper");
    expect(control.className).toContain("text-[#292A28]");
    // secondary control = paper/10 inset
    expect(
      within(card).getByRole("button", { name: strings.bake.bakeTimer.edit }).className,
    ).toContain("bg-paper/10");
  });

  it("unifies content sections on the shared glass recipe", () => {
    const { container } = render(
      <StageScreen stage={getStage(4)!} activeBake={makeBake(4)} api={makeApi()} />,
    );
    expect(container.querySelectorAll(".bg-paper.shadow-sm").length).toBe(0);
    const folds = screen.getByText("קיפולים").closest("section")!;
    expect(folds.className).toContain("rounded-[2rem]");
    expect(folds.className).toContain("supports-[backdrop-filter]:backdrop-blur-md");
  });

  it("makes the advance CTA the charcoal pill and keeps back quiet", () => {
    render(<StageScreen stage={getStage(4)!} activeBake={makeBake(4)} api={makeApi()} />);
    const next = screen.getByRole("button", { name: /^הבא$/ });
    expect(next.className).toContain("bg-[#292A28]");
    expect(next.className).toContain("rounded-full");
    expect(screen.getByRole("button", { name: /^חזרה$/ }).className).not.toContain(
      "bg-[#292A28]",
    );
  });

  it("leaves one orange moment: the current progress dot", () => {
    const { container } = render(
      <StageScreen stage={getStage(4)!} activeBake={makeBake(4, { subStep: 2 })} api={makeApi()} />,
    );
    const strip = screen.getByRole("progressbar", { name: "שלב 4 מתוך 12" });
    expect(strip.querySelector('[data-state="current"]')!.className).toContain("to-accent");
    expect(strip.querySelectorAll('[data-state="past"] , [data-state="future"]').length).toBe(11);
    expect(container.querySelectorAll('[class*="to-accent"]').length).toBe(1);
    expect(container.querySelectorAll(".text-accent").length).toBe(0);
  });
});

describe("StageScreen — bulk (stage 4) sub-step flow", () => {
  const initialFoldWait =
    "לפני הקיפול הראשון: השאירו את הבצק מכוסה והמתינו 15–20 דקות. זמן הבאלק כבר נספר מהרגע שהשאור נכנס.";

  it("shows the initial rest while no fold has been recorded", () => {
    render(
      <StageScreen stage={getStage(4)!} activeBake={makeBake(4, { subStep: 0 })} api={makeApi()} />
    );

    const message = screen.getByText((_, element) => element?.textContent === initialFoldWait);
    expect(message).toBeInTheDocument();
    const duration = within(message).getByText("15–20");
    expect(duration).toHaveAttribute("dir", "ltr");
    expect(duration.className).toContain("num");
  });

  it("hides the initial rest after the first recorded fold", () => {
    render(
      <StageScreen stage={getStage(4)!} activeBake={makeBake(4, { subStep: 1 })} api={makeApi()} />
    );

    expect(
      screen.queryByText((_, element) => element?.textContent === initialFoldWait)
    ).not.toBeInTheDocument();
  });

  it("primary always shows 'הבא' (folds are optional)", () => {
    const stage = getStage(4)!;
    render(
      <StageScreen stage={stage} activeBake={makeBake(4, { subStep: 0 })} api={makeApi()} />
    );
    expect(screen.getByRole("button", { name: /^הבא$/ })).toBeInTheDocument();
  });

  it("in-page 'סיימתי קיפול' button advances subStep without leaving the stage", () => {
    const stage = getStage(4)!;
    const api = makeApi();
    render(
      <StageScreen stage={stage} activeBake={makeBake(4, { subStep: 0 })} api={api} />
    );
    fireEvent.click(screen.getByRole("button", { name: "סיימתי קיפול" }));
    expect(api.advanceSubStep).toHaveBeenCalledOnce();
    expect(api.commitTo).not.toHaveBeenCalled();
  });

  it("hides the in-page 'סיימתי קיפול' button once all folds are done", () => {
    const stage = getStage(4)!;
    render(
      <StageScreen stage={stage} activeBake={makeBake(4, { subStep: 4 })} api={makeApi()} />
    );
    expect(screen.queryByRole("button", { name: "סיימתי קיפול" })).not.toBeInTheDocument();
  });

  it("primary advances to stage 5 regardless of fold count", () => {
    const stage = getStage(4)!;
    const api = makeApi();
    render(
      <StageScreen stage={stage} activeBake={makeBake(4, { subStep: 0 })} api={api} />
    );
    fireEvent.click(screen.getByRole("button", { name: /^הבא$/ }));
    expect(api.commitTo).toHaveBeenCalledWith(5);
    expect(routerMock.push).toHaveBeenCalledWith("/bake/stage/5");
  });

  it("lifts the bulk timer out of the folds section into the shared card", () => {
    const stage = getStage(4)!;
    render(<StageScreen stage={stage} activeBake={makeBake(4)} api={makeApi()} />);
    const card = screen.getByTestId("bake-timer-card");
    const foldsSection = screen.getByText("קיפולים").closest("section");

    // The charcoal hero must not nest inside the folds glass card, but the
    // fold-cadence hint it used to sit under stays where it was.
    expect(foldsSection).not.toContainElement(card);
    expect(
      within(foldsSection!).getByText(/המרווחים יכולים לגדול ככל שהבצק מתחזק/),
    ).toBeInTheDocument();
  });

  it("shows the fold interval hint near the timer", () => {
    const stage = getStage(4)!;
    render(<StageScreen stage={stage} activeBake={makeBake(4)} api={makeApi()} />);
    expect(screen.getByText(/המרווחים יכולים לגדול ככל שהבצק מתחזק/)).toBeInTheDocument();
  });

  it("swaps to the quiet-wait message once all folds are done", () => {
    const stage = getStage(4)!;
    render(
      <StageScreen stage={stage} activeBake={makeBake(4, { subStep: 4 })} api={makeApi()} />
    );
    expect(screen.getByText(/כל הקיפולים בוצעו/)).toBeInTheDocument();
    expect(
      screen.queryByText(/המרווחים יכולים לגדול ככל שהבצק מתחזק/)
    ).not.toBeInTheDocument();
  });

  it("does not show the quiet-wait message while folds remain", () => {
    const stage = getStage(4)!;
    render(
      <StageScreen stage={stage} activeBake={makeBake(4, { subStep: 2 })} api={makeApi()} />
    );
    expect(screen.queryByText(/כל הקיפולים בוצעו/)).not.toBeInTheDocument();
    expect(screen.getByText(/המרווחים יכולים לגדול ככל שהבצק מתחזק/)).toBeInTheDocument();
  });
});

describe("StageScreen — bakingMethod variants (stages 8-10)", () => {
  it("stage 8 with method='closed-vessel' uses the base content (סיר)", () => {
    const stage = getStage(8)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(8, { bakingMethod: "closed-vessel" })}
        api={makeApi()}
      />
    );
    expect(screen.getByText(/מחממים את התנור והסיר/)).toBeInTheDocument();
  });

  it("stage 8 with method='open-with-steam' uses the open-surface variant", () => {
    const stage = getStage(8)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(8, { bakingMethod: "open-with-steam" })}
        api={makeApi()}
      />
    );
    expect(screen.getByText(/מחממים משטח אפייה \+ תבנית אדים/)).toBeInTheDocument();
    expect(screen.queryByText(/מחממים את התנור והסיר/)).not.toBeInTheDocument();
  });

  it("stage 8 with method='other' uses the generic variant", () => {
    const stage = getStage(8)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(8, { bakingMethod: "other" })}
        api={makeApi()}
      />
    );
    expect(screen.getByText(/מחממים את התנור והציוד שלכם/)).toBeInTheDocument();
  });

  it("stage 9 with method='open-with-steam' uses the open-surface variant", () => {
    const stage = getStage(9)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(9, { bakingMethod: "open-with-steam" })}
        api={makeApi()}
      />
    );
    expect(screen.getByText(/20 דקות עם אדים חיצוניים/)).toBeInTheDocument();
  });

  it("stage 9 with method='other' uses the generic variant", () => {
    const stage = getStage(9)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(9, { bakingMethod: "other" })}
        api={makeApi()}
      />
    );
    expect(screen.getByText(/20 דקות עם אדים — לפי הסטאפ שלכם/)).toBeInTheDocument();
  });

  it("stage 10 with method='open-with-steam' uses the open-surface variant", () => {
    const stage = getStage(10)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(10, { bakingMethod: "open-with-steam" })}
        api={makeApi()}
      />
    );
    expect(screen.getByText(/מוציאים את האדים/)).toBeInTheDocument();
  });

  it("stage 10 with method='other' uses the generic variant", () => {
    const stage = getStage(10)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(10, { bakingMethod: "other" })}
        api={makeApi()}
      />
    );
    expect(screen.getByText(/מסירים את האדים — לפי הסטאפ שלכם/)).toBeInTheDocument();
  });

  it("stage 1 is unaffected by bakingMethod choice", () => {
    const stage = getStage(1)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(1, { bakingMethod: "open-with-steam" })}
        api={makeApi()}
      />
    );
    // base briefing heading still renders
    expect(screen.getByText(stage.briefing.heading)).toBeInTheDocument();
  });

  it("stage 8 with method='other' renders a SafetyWarning above the briefing", () => {
    const stage = getStage(8)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(8, { bakingMethod: "other" })}
        api={makeApi()}
      />
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/250°C/);
    expect(alert).toHaveTextContent(/זכוכית רגילה תיסדק/);
  });

  it("stage 8 with method='closed-vessel' does NOT render a SafetyWarning", () => {
    const stage = getStage(8)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(8, { bakingMethod: "closed-vessel" })}
        api={makeApi()}
      />
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("stage 8 with method='open-with-steam' does NOT render a SafetyWarning", () => {
    const stage = getStage(8)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(8, { bakingMethod: "open-with-steam" })}
        api={makeApi()}
      />
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("StageScreen — timer stage", () => {
  it("shows the shared timer card in idle state", () => {
    const stage = getStage(7)!;
    render(<StageScreen stage={stage} activeBake={makeBake(7)} api={makeApi()} />);
    expect(screen.getByTestId("bake-timer-card")).toHaveAttribute(
      "data-surface",
      "glass",
    );
    expect(
      screen.getByRole("button", { name: strings.bake.bakeTimer.start }),
    ).toBeInTheDocument();
  });

  it("'הבא' is still enabled regardless of timer state", () => {
    const stage = getStage(7)!;
    const api = makeApi();
    render(<StageScreen stage={stage} activeBake={makeBake(7)} api={api} />);
    const nextBtn = screen.getByRole("button", { name: /^הבא$/ });
    expect(nextBtn).not.toBeDisabled();
    fireEvent.click(nextBtn);
    expect(api.commitTo).toHaveBeenCalledWith(8);
  });

  it("starts the wait through the wheel instead of a fixed stage duration", () => {
    const stage = getStage(7)!;
    const api = makeApi();
    render(<StageScreen stage={stage} activeBake={makeBake(7)} api={api} />);

    // The card opens the picker; nothing starts until the baker confirms.
    fireEvent.click(screen.getByRole("button", { name: strings.bake.bakeTimer.start }));
    expect(api.startTimer).not.toHaveBeenCalled();

    const dialog = screen.getByRole("dialog", { name: strings.bake.bakeTimer.setupTitle });
    fireEvent.click(within(dialog).getByRole("option", { name: "10 שעות" }));
    fireEvent.click(within(dialog).getByRole("option", { name: "30 דקות" }));
    fireEvent.click(
      within(dialog).getByRole("button", { name: strings.bake.bakeTimer.start }),
    );
    expect(api.startTimer).toHaveBeenCalledWith((10 * 60 + 30) * 60);
  });
});

describe("StageScreen — in-bake timeline sheet", () => {
  it("timeline sheet is not visible by default", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("tapping the stepper opens the timeline sheet", () => {
    const stage = getStage(1)!;
    render(<StageScreen stage={stage} activeBake={makeBake(1)} api={makeApi()} />);
    const button = screen.getByLabelText("פתח טיימליין");
    fireEvent.pointerDown(button, { clientX: 0, clientY: 0 });
    fireEvent.pointerUp(button, { clientX: 0, clientY: 0 });
    fireEvent.click(button, { detail: 1 });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("closing the sheet via ✕ hides it", () => {
    const stage = getStage(3)!;
    render(<StageScreen stage={stage} activeBake={makeBake(3)} api={makeApi()} />);
    const button = screen.getByLabelText("פתח טיימליין");
    fireEvent.pointerDown(button, { clientX: 0, clientY: 0 });
    fireEvent.pointerUp(button, { clientX: 0, clientY: 0 });
    fireEvent.click(button, { detail: 1 });
    fireEvent.click(screen.getByLabelText("סגור טיימליין"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("StageScreen — done (stage 12)", () => {
  it("primary says 'סיימתי' and navigates to /bake/done", () => {
    const stage = getStage(12)!;
    const api = makeApi();
    render(<StageScreen stage={stage} activeBake={makeBake(12)} api={api} />);
    fireEvent.click(screen.getByRole("button", { name: "סיימתי" }));
    expect(routerMock.push).toHaveBeenCalledWith("/bake/done");
  });

  it("done stage has no checklist (none defined in data)", () => {
    const stage = getStage(12)!;
    render(<StageScreen stage={stage} activeBake={makeBake(12)} api={makeApi()} />);
    expect(screen.queryByText("מתי להמשיך לשלב הבא")).not.toBeInTheDocument();
  });
});

describe("StageScreen — end-of-bulk reference photo (stage 4)", () => {
  it("renders the check image inside the checklist card", () => {
    const stage = getStage(4)!;
    render(<StageScreen stage={stage} activeBake={makeBake(4)} api={makeApi()} />);
    expect(
      screen.getByRole("img", { name: stage.checkImageAlt! })
    ).toBeInTheDocument();
  });
});

describe("StageScreen — rescue entry (feature 20)", () => {
  it("shows the rescue trigger on stages with rescue content", () => {
    for (const n of [4, 5, 6, 7]) {
      const { unmount } = render(
        <StageScreen stage={getStage(n)!} activeBake={makeBake(n)} api={makeApi()} />
      );
      expect(
        screen.getByRole("button", { name: /^משהו לא מסתדר\?$/ }),
        `stage ${n}`
      ).toBeInTheDocument();
      unmount();
    }
  });

  it("hides the rescue trigger on stages without rescue content", () => {
    for (const n of [2, 9, 12]) {
      const { unmount } = render(
        <StageScreen stage={getStage(n)!} activeBake={makeBake(n)} api={makeApi()} />
      );
      expect(
        screen.queryByRole("button", { name: /^משהו לא מסתדר\?$/ }),
        `stage ${n}`
      ).not.toBeInTheDocument();
      unmount();
    }
  });

  it("opens the rescue sheet, keeps fold progress, and closes cleanly", async () => {
    render(
      <StageScreen
        stage={getStage(4)!}
        activeBake={makeBake(4, { subStep: 2 })}
        api={makeApi()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /משהו לא מסתדר/ }));
    expect(
      screen.getByRole("dialog", { name: "אבחון מהיר" })
    ).toBeInTheDocument();
    expect(screen.getByText(/קיפולים בוצעו/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "סגור" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "אבחון מהיר" })
      ).not.toBeInTheDocument()
    );
    expect(screen.getByText(/קיפולים בוצעו/)).toBeInTheDocument();
  });
});

describe("StageScreen — dough temp shadow (stage 4)", () => {
  it("stage 4 shows the measurement prompt; skipping changes nothing else", () => {
    const stage = getStage(4)!;
    render(<StageScreen stage={stage} activeBake={makeBake(4)} api={makeApi()} />);
    expect(screen.getByText(strings.bake.doughTemp.prompt)).toBeInTheDocument();
    expect(screen.queryByText(/לפי טמפ׳ הבצק/)).not.toBeInTheDocument();
  });

  it("non-bulk stages do not render the card", () => {
    const stage = getStage(3)!;
    render(<StageScreen stage={stage} activeBake={makeBake(3)} api={makeApi()} />);
    expect(screen.queryByText(strings.bake.doughTemp.prompt)).not.toBeInTheDocument();
  });

  it("a stored measurement renders the shadow line on load", () => {
    const stage = getStage(4)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(4, { doughTempC: 28 })}
        api={makeApi()}
      />
    );
    expect(screen.getByText(/לפי טמפ׳ הבצק/)).toBeInTheDocument();
  });

  it("saving a measurement calls api.setDoughTemp with the value", () => {
    const stage = getStage(4)!;
    const api = makeApi();
    render(<StageScreen stage={stage} activeBake={makeBake(4)} api={api} />);
    fireEvent.click(screen.getByRole("button", { name: strings.bake.doughTemp.measured }));
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "27.5" } });
    fireEvent.click(screen.getByRole("button", { name: strings.bake.doughTemp.save }));
    expect(api.setDoughTemp).toHaveBeenCalledWith(27.5);
  });
});

describe("StageScreen — bulk decision zone (feature 31)", () => {
  it("shows the decision rule on the bulk stage", () => {
    render(<StageScreen stage={getStage(4)!} activeBake={makeBake(4)} api={makeApi()} />);
    expect(screen.getByText(strings.bake.bulkDecisionRule)).toBeInTheDocument();
  });

  it("keeps the decision rule off every other stage", () => {
    for (const n of [2, 3, 5, 6, 7]) {
      const { unmount } = render(
        <StageScreen stage={getStage(n)!} activeBake={makeBake(n)} api={makeApi()} />
      );
      expect(
        screen.queryByText(strings.bake.bulkDecisionRule),
        `stage ${n}`
      ).not.toBeInTheDocument();
      unmount();
    }
  });

  it("opens the existing rescue sheet from the compare link", () => {
    render(<StageScreen stage={getStage(4)!} activeBake={makeBake(4)} api={makeApi()} />);
    fireEvent.click(
      screen.getByRole("button", { name: strings.bake.bulkCompareTrigger })
    );
    const sheet = screen.getByRole("dialog", { name: "אבחון מהיר" });
    expect(within(sheet).getByText("תת-תסיסה — הבצק איטי")).toBeInTheDocument();
    expect(within(sheet).getByText("תסיסת-יתר — הבצק רך מדי")).toBeInTheDocument();
  });

  it("offers the compare link only on the bulk stage", () => {
    for (const n of [2, 5, 6, 7]) {
      const { unmount } = render(
        <StageScreen stage={getStage(n)!} activeBake={makeBake(n)} api={makeApi()} />
      );
      expect(
        screen.queryByRole("button", { name: strings.bake.bulkCompareTrigger }),
        `stage ${n}`
      ).not.toBeInTheDocument();
      unmount();
    }
  });
});

describe("StageScreen — one shared timer shell (feature 27, T4a)", () => {
  it.each([[1], [2], [4], [7], [8], [9], [10], [11]])(
    "stage %i renders the shared BakeTimer card, not the old pill",
    (n) => {
      const stage = getStage(n)!;
      const { unmount } = render(
        <StageScreen stage={stage} activeBake={makeBake(n)} api={makeApi()} />,
      );
      expect(screen.getByTestId("bake-timer-card")).toBeInTheDocument();
      unmount();
    },
  );

  it.each([[3], [5], [6], [12]])("stage %i carries no timer at all", (n) => {
    const stage = getStage(n)!;
    const { unmount } = render(
      <StageScreen stage={stage} activeBake={makeBake(n)} api={makeApi()} />,
    );
    expect(screen.queryByTestId("bake-timer-card")).not.toBeInTheDocument();
    unmount();
  });

  it("keeps the migrated stages on the shared clock so the countdown ticks", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-06T10:00:00Z"));
    const stage = getStage(7)!;
    render(
      <StageScreen
        stage={stage}
        activeBake={makeBake(7, {
          timerStartedAt: Date.now(),
          timerDurationSeconds: 20 * 60,
        })}
        api={makeApi()}
      />,
    );
    expect(screen.getByText("20:00")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByText("19:00")).toBeInTheDocument();
  });
});

describe("StageScreen — stage 4 readiness video in the decision zone (F31 T3)", () => {
  const bulkStage = () => getStage(4)!;

  it("offers the asset as a card — never an inline player in the page flow", () => {
    const { container } = render(
      <StageScreen stage={bulkStage()} activeBake={makeBake(4)} api={makeApi()} />,
    );
    expect(screen.getByRole("button", { name: /ככה נראה בצק מוכן/ })).toBeInTheDocument();
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("sits after the folds section and immediately before the checklist", () => {
    render(<StageScreen stage={bulkStage()} activeBake={makeBake(4)} api={makeApi()} />);
    const card = screen.getByRole("button", { name: /ככה נראה בצק מוכן/ });
    const folds = screen.getByText("קיפולים").closest("section")!;
    const checklist = screen.getByRole("region", { name: "מתי להמשיך לשלב הבא" });

    const after = (a: Element, b: Element) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(after(folds, card)).toBe(true);
    expect(after(card, checklist)).toBe(true);
  });

  it("plays the readiness short in the sheet on tap", () => {
    render(<StageScreen stage={bulkStage()} activeBake={makeBake(4)} api={makeApi()} />);
    fireEvent.click(screen.getByRole("button", { name: /ככה נראה בצק מוכן/ }));

    const dialog = screen.getByRole("dialog");
    const iframe = dialog.querySelector("iframe")!;
    expect(iframe.getAttribute("src")).toContain("youtube.com/embed/vkJqIwbapf0");
  });

  it("keeps the stretch & fold demo off the main path", () => {
    const { container } = render(
      <StageScreen stage={bulkStage()} activeBake={makeBake(4)} api={makeApi()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /ככה נראה בצק מוכן/ }));
    expect(document.body.innerHTML).not.toContain("jrDy90gD710");
    expect(container.innerHTML).not.toContain("jrDy90gD710");
  });

  it("does not disturb the fold counter or the timer while the sheet opens and closes", () => {
    const api = makeApi();
    const bake = makeBake(4, {
      subStep: 2,
      timerStartedAt: 1000,
      timerDurationSeconds: 30 * 60,
    });
    render(<StageScreen stage={bulkStage()} activeBake={bake} api={api} />);
    const foldsBefore = screen.getByText("קיפולים").closest("section")!.textContent;

    fireEvent.click(screen.getByRole("button", { name: /ככה נראה בצק מוכן/ }));
    fireEvent.click(screen.getByRole("button", { name: "סגור" }));

    expect(screen.getByText("קיפולים").closest("section")!.textContent).toBe(foldsBefore);
    expect(api.advanceSubStep).not.toHaveBeenCalled();
    expect(api.startTimer).not.toHaveBeenCalled();
    expect(api.pauseTimer).not.toHaveBeenCalled();
    expect(api.resetTimer).not.toHaveBeenCalled();
  });

  it("leaves a landscape stage's media inline and above the checklist", () => {
    const { container } = render(
      <StageScreen stage={getStage(5)!} activeBake={makeBake(5)} api={makeApi()} />,
    );
    const iframe = container.querySelector("iframe")!;
    expect(iframe.getAttribute("src")).toContain("youtube.com/embed/IWA0RAAsBHg");
    expect(screen.queryByRole("button", { name: /ככה נראה בצק מוכן/ })).not.toBeInTheDocument();

    const checklist = screen.getByRole("region", { name: "מתי להמשיך לשלב הבא" });
    expect(
      (iframe.compareDocumentPosition(checklist) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    ).toBe(true);
  });
});

describe("StageScreen — bulk depth layer (F31 T5)", () => {
  it("offers the bulk guide from stage 4 under its own label", () => {
    render(<StageScreen stage={getStage(4)!} activeBake={makeBake(4)} api={makeApi()} />);
    expect(
      screen.getByRole("button", { name: "הסבר על התסיסה הראשונית" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "הסבר על אוטוליזה" }),
    ).not.toBeInTheDocument();
  });

  it("opens the guide without disturbing the bake, and closes back to the trigger", async () => {
    const api = makeApi();
    const bake = makeBake(4, { subStep: 2, doughTempC: 27 });
    render(<StageScreen stage={getStage(4)!} activeBake={bake} api={api} />);

    const trigger = screen.getByRole("button", { name: "הסבר על התסיסה הראשונית" });
    trigger.focus();
    fireEvent.click(trigger);

    const guide = screen.getByRole("dialog");
    expect(within(guide).getByTestId("guide-folds")).toBeInTheDocument();
    // the measured dough temp reaches the guidance engine
    expect(
      within(guide).getByText(
        getStageKnowledge(4)!.recipeContext.guidance.warmKitchen!,
      ),
    ).toBeInTheDocument();

    fireEvent.click(within(guide).getByRole("button", { name: "סגור" }));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(api.advanceSubStep).not.toHaveBeenCalled();
    expect(api.startTimer).not.toHaveBeenCalled();
    expect(api.setDoughTemp).not.toHaveBeenCalled();
  });

  it("keeps stage 2's guide on its own label", () => {
    render(<StageScreen stage={getStage(2)!} activeBake={makeBake(2)} api={makeApi()} />);
    expect(screen.getByRole("button", { name: "הסבר על אוטוליזה" })).toBeInTheDocument();
  });
});
