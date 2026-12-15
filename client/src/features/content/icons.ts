import { Accessibility, Activity, Baby, Bone, Brain, Dumbbell, Footprints, Hand, HeartPulse, PersonStanding, Stethoscope, Waves, type LucideIcon } from 'lucide-react';

/** Icons an editor can pick for a service. Stored by key so the list can grow. */
export const PAGE_ICONS: Record<string, LucideIcon> = {
  bone: Bone,
  dumbbell: Dumbbell,
  activity: Activity,
  brain: Brain,
  'heart-pulse': HeartPulse,
  footprints: Footprints,
  hand: Hand,
  baby: Baby,
  accessibility: Accessibility,
  'person-standing': PersonStanding,
  waves: Waves,
  stethoscope: Stethoscope,
};

export function pageIcon(key?: string): LucideIcon {
  return (key && PAGE_ICONS[key]) || Stethoscope;
}
