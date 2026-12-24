// OWNER: content agent (PLAN.md §9, package B).
import type { QuestionPack } from '../../game/types';
import { classicPack } from './classic';
import { officePack } from './office';
import { pinoyPack } from './pinoy';

/** Built-in packs in display order. The first one is the default. */
export const BUILT_IN_PACKS: QuestionPack[] = [classicPack, officePack, pinoyPack];
