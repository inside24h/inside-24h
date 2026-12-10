// Parts of the UI that only open on demand (Compare, Browse, the profile drawer, the video fallback...). Each is a
// drop-in replacement for the real component: loaded on first use (own small chunk in the hosted build, inlined in
// the single file) and wrapped in its own Suspense, so the caller needs no changes. prefetchUi() warms them up
// once the page is idle, so a tap rarely waits for the network.
import { lazy, Suspense, type ComponentType } from 'react';
import type { Compare as CompareT } from './Compare';
import type { YourBody as YourBodyT } from './YourBody';
import type { EveryDay as EveryDayT } from './EveryDay';
import type { Pro as ProT } from './Pro';
import type { VideoFallback as VideoFallbackT } from './VideoFallback';
import type { Browse as BrowseT } from './Browse';
import type { MomentShare as MomentShareT } from './MomentShare';
import type { StoryCard as StoryCardT } from './story/StoryCard';
import type { BodyScoreMethod as BodyScoreMethodT } from './story/BodyScoreMethod';
import type { StoryPanel as StoryPanelT } from './StoryPanel';
import type { Passport as PassportT } from './Passport';
import type { YouDrawIt as YouDrawItT } from './explore/YouDrawIt';
import type { EventPins as EventPinsT } from './explore/EventPins';
import type { Explore as ExploreT } from './explore/Explore';
import type { CurveTable as CurveTableT } from './explore/CurveTable';

const loaders = {
  Compare: () => import('./Compare').then((m) => ({ default: m.Compare })),
  YourBody: () => import('./YourBody').then((m) => ({ default: m.YourBody })),
  EveryDay: () => import('./EveryDay').then((m) => ({ default: m.EveryDay })),
  Pro: () => import('./Pro').then((m) => ({ default: m.Pro })),
  VideoFallback: () => import('./VideoFallback').then((m) => ({ default: m.VideoFallback })),
  Browse: () => import('./Browse').then((m) => ({ default: m.Browse })),
  MomentShare: () => import('./MomentShare').then((m) => ({ default: m.MomentShare })), // (audit C3: with share.ts)
  // phase P1: the Food Story (the calm view's Story card) and the Body Score method in "How we know"
  StoryCard: () => import('./story/StoryCard').then((m) => ({ default: m.StoryCard })),
  BodyScoreMethod: () => import('./story/BodyScoreMethod').then((m) => ({ default: m.BodyScoreMethod })),
  // phase P3 (first-load diet): the detail panels shown once a food is open
  StoryPanel: () => import('./StoryPanel').then((m) => ({ default: m.StoryPanel })),
  Passport: () => import('./Passport').then((m) => ({ default: m.Passport })),
  // phase P5: the explorables (You Draw It, the pins on the slider, the "Try it yourself" panel)
  YouDrawIt: () => import('./explore/YouDrawIt').then((m) => ({ default: m.YouDrawIt })),
  EventPins: () => import('./explore/EventPins').then((m) => ({ default: m.EventPins })),
  Explore: () => import('./explore/Explore').then((m) => ({ default: m.Explore })),
  CurveTable: () => import('./explore/CurveTable').then((m) => ({ default: m.CurveTable })),
};

function onDemand<C extends (props: never) => unknown>(load: () => Promise<{ default: C }>) {
  type P = Parameters<C> extends [infer A, ...unknown[]] ? A : object; // no props (Pro) → {}
  const L = lazy(load as unknown as () => Promise<{ default: ComponentType<object> }>);
  return (props: P) => <Suspense fallback={null}><L {...(props as object)} /></Suspense>;
}

export const Compare = onDemand<typeof CompareT>(loaders.Compare);
export const YourBody = onDemand<typeof YourBodyT>(loaders.YourBody);
export const EveryDay = onDemand<typeof EveryDayT>(loaders.EveryDay);
export const Pro = onDemand<typeof ProT>(loaders.Pro);
export const VideoFallback = onDemand<typeof VideoFallbackT>(loaders.VideoFallback);
export const Browse = onDemand<typeof BrowseT>(loaders.Browse);
export const MomentShare = onDemand<typeof MomentShareT>(loaders.MomentShare);
export const StoryCard = onDemand<typeof StoryCardT>(loaders.StoryCard);
export const BodyScoreMethod = onDemand<typeof BodyScoreMethodT>(loaders.BodyScoreMethod);
export const StoryPanel = onDemand<typeof StoryPanelT>(loaders.StoryPanel);
export const Passport = onDemand<typeof PassportT>(loaders.Passport);
export const YouDrawIt = onDemand<typeof YouDrawItT>(loaders.YouDrawIt);
export const EventPins = onDemand<typeof EventPinsT>(loaders.EventPins);
export const Explore = onDemand<typeof ExploreT>(loaders.Explore);
export const CurveTable = onDemand<typeof CurveTableT>(loaders.CurveTable);

/** Fetch every on-demand part in the background (call when idle). */
export function prefetchUi() {
  for (const l of Object.values(loaders)) l().catch(() => { /* loaded again on first use */ });
}
