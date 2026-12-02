import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { TwistyPlayer } from "cubing/twisty";
import type { KPattern } from "cubing/kpuzzle";
import { puzzleInfo, type Puzzle } from "@/lib/puzzles";
import { Button } from "@/components/ui/button";
import { recoverFromMissingFiles } from "@/lib/boot-recovery";

export interface PuzzlePlayerHandle { move: (move: string) => void; recenter: () => void }
type CubingModules = [typeof import("cubing/twisty"), typeof import("cubing/puzzles")];
let cubingModules: Promise<CubingModules> | null = null;

function loadCubingModules() {
  cubingModules ??= Promise.all([import("cubing/twisty"), import("cubing/puzzles")]).catch((error: unknown) => {
    cubingModules = null;
    throw error;
  });
  return cubingModules;
}

function isMissingChunk(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /failed to fetch dynamically imported module|importing a module script failed|chunkloaderror/i.test(message);
}

export const PuzzlePlayer = forwardRef<PuzzlePlayerHandle, {
  puzzle: Puzzle; scramble: string; onTurn: () => void; onSolved: () => void;
}>(function PuzzlePlayer({ puzzle, scramble, onTurn, onSolved }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<TwistyPlayer | null>(null);
  const latest = useRef({ onTurn, onSolved });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  latest.current = { onTurn, onSolved };
  useImperativeHandle(ref, () => ({
    move: (m) => player.current?.experimentalAddMove(m),
    recenter: () => { if (player.current) { player.current.cameraLatitude = 30; player.current.cameraLongitude = 30; } },
  }));
  useEffect(() => {
    let cancelled = false;
    let current: TwistyPlayer | null = null;
    setStatus("loading");
    async function initialize() {
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const [{ TwistyPlayer }, { puzzles }] = await loadCubingModules();
          const loader = puzzles[puzzle];
          if (!loader) throw new Error(`Unknown puzzle: ${puzzle}`);
          const kpuzzle = await loader.kpuzzle();
          let pattern: KPattern = kpuzzle.defaultPattern().applyAlg(scramble);
          if (cancelled || !host.current) return;
          current = new TwistyPlayer({ puzzle, experimentalSetupAlg: scramble, background: "none", controlPanel: "none", viewerLink: "none", hintFacelets: "none", experimentalMovePressInput: "basic", tempoScale: 3 });
          const model = (current as unknown as { experimentalModel?: { experimentalAddMove?: (move: string | { toString(): string }, options?: unknown) => void } }).experimentalModel;
          if (!model?.experimentalAddMove) throw new Error("Puzzle controls did not initialize");
          const add = model.experimentalAddMove.bind(model);
          model.experimentalAddMove = (move, options) => {
            try {
              const next = pattern.applyMove(move.toString());
              latest.current.onTurn();
              pattern = next;
              add(move, options);
              let solved = pattern.isIdentical(kpuzzle.defaultPattern());
              try { solved = pattern.experimentalIsSolved({ ignorePuzzleOrientation: true, ignoreCenterOrientation: true }); } catch { /* Other puzzles use their exact solved pattern. */ }
              if (solved) latest.current.onSolved();
            } catch { /* Ignore unsupported notation for this puzzle. */ }
          };
          player.current = current;
          host.current.replaceChildren(current);
          setStatus("ready");
          return;
        } catch (error) {
          lastError = error;
          if (cancelled) return;
          cubingModules = null;
          if (attempt < 2) await new Promise((resolve) => window.setTimeout(resolve, 350 * (attempt + 1)));
        }
      }
      if (cancelled) return;
      console.error(`Could not initialize ${puzzleInfo(puzzle).label}`, lastError);
      setStatus("error");
      if (isMissingChunk(lastError)) recoverFromMissingFiles();
    }
    void initialize();
    return () => { cancelled = true; current?.remove(); player.current = null; };
  }, [puzzle, scramble, retry]);

  return (
    <div className="puzzle-player" aria-label="Interactive puzzle">
      <div ref={host} className="puzzle-player-host" />
      {status !== "ready" && (
        <div className="puzzle-player-message" role={status === "error" ? "alert" : "status"}>
          <span>{status === "loading" ? `Loading ${puzzleInfo(puzzle).label}…` : `Couldn’t load ${puzzleInfo(puzzle).label}.`}</span>
          {status === "error" && <Button variant="pill" size="sm" onClick={() => setRetry((value) => value + 1)}>Try again</Button>}
        </div>
      )}
    </div>
  );
});