// The one saved Progress object for the app.
import { loadProgress, saveProgress, type Progress } from "./game/progress.ts";

function storage(): Storage | null {
	try {
		return window.localStorage;
	} catch {
		return null;
	}
}

export const progress: Progress = loadProgress(storage());

export function save(): void {
	saveProgress(storage(), progress);
}
