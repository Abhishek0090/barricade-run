import { chaiDef } from "./chai/def";
import { cityDef } from "./city/def";
import { dangalDef } from "./dangal/def";
import { driveDef } from "./drive/def";
import { localDef } from "./local/def";
import { railDef } from "./rail/def";
import { runnerDef } from "./runner/def";
import type { GameDef } from "./shared/types";
import { zoneDef } from "./zone/def";

/** Every game in the arcade, in hub order. */
export const GAMES: GameDef[] = [runnerDef, driveDef, cityDef, zoneDef, chaiDef, railDef, dangalDef, localDef];
