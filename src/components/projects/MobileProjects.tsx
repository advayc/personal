import type { ReactNode } from "react";
import { spyWalkthroughs } from "./spyWalkthroughs";
import PhoneShowcase, { type PhoneFlow, type PhoneScreen } from "./PhoneShowcase";

const sevaAssets = "/projects/seva-eats";

function sevaScreen(
  file: string,
  title: string,
  detail: string,
  action?: [label: string, x: number, y: number, width: number, height: number],
): PhoneScreen {
  const src = `${sevaAssets}/${file}.webp`;
  if (!action) return { title, detail, src };
  const [label, x, y, width, height] = action;
  return {
    title,
    detail,
    src,
    tap: { label, left: x / 4.3, top: y / 8.8, width: width / 4.3, height: height / 8.8 },
  };
}

const sevaFlows: PhoneFlow[] = [
  {
    title: "Onboarding",
    screens: [
      sevaScreen("welcome", "Get started", "The welcome screen introduces the free meal service. Tap Get Started to follow onboarding.", ["Get started", 24, 574, 382, 51]),
      sevaScreen("langar", "Learn about the service", "Seva Eats explains who can request meals, what is free, and how the service protects dignity.", ["Learn more", 24, 681, 382, 48]),
      sevaScreen("role", "Choose a role", "Recipients and volunteers get different paths through the same app. Tap I need a meal to follow the recipient path.", ["Choose the recipient path", 24, 215, 382, 156]),
      sevaScreen("process", "See how it works", "A short overview walks through the process before sign-in.", ["Continue to sign-in options", 24, 808, 382, 48]),
      sevaScreen("sign-in", "Choose how to continue", "The web app offers Google, email, and a guest option."),
    ],
  },
  {
    title: "Request a meal",
    screens: [
      sevaScreen("hub", "Choose a hub", "Compare nearby pickup hubs by availability and delivery window. Tap the Mississauga hub to continue.", ["Choose Mississauga Central Hub", 16, 534, 398, 138]),
      sevaScreen("meals", "Choose your meals", "Browse free langar meals and see how many people each option serves. Tap Dal & Rice to add it.", ["Add Dal & Rice", 16, 242, 193, 171]),
      sevaScreen("meals-selected", "Review your meal selection", "Adjust quantities in the meal cards and use Continue when you’re ready.", ["Continue to delivery details", 271, 801, 143, 47]),
      sevaScreen("details", "Set up the handoff", "The request keeps the meal summary, contact details, and delivery preferences together. Tap Request Drop-off to see the sample tracker.", ["View sample request tracking", 16, 792, 398, 55]),
      sevaScreen("tracking", "Track the request", "The progress view shows when a driver is matched, on the way, or has handed off the meal."),
    ],
  },
  {
    title: "Volunteer",
    screens: [
      sevaScreen("shift", "Review the shift", "The volunteer view lists the gurdwara pickup window, meal counts, and the stops in delivery order.", ["Start the sample route", 16, 793, 398, 55]),
      sevaScreen("pickup", "Pick up at the gurdwara", "The pickup screen shows the destination and the steps before the first delivery. Tap the arrival button to check in.", ["Check in at the gurdwara", 16, 763, 398, 55]),
      sevaScreen("loaded", "Load the meals", "Once the meals are loaded, the volunteer can move straight to the first stop.", ["Start deliveries", 16, 762, 398, 55]),
      sevaScreen("drop-off", "Navigate to a drop-off", "Each stop shows the destination and lets the volunteer mark their arrival.", ["Mark arrival at the first stop", 16, 762, 398, 55]),
      sevaScreen("handoff", "Prepare the handoff", "At the door, the volunteer can start the handoff and update the stop before continuing the route."),
    ],
  },
];

export function SpyShowcase({ children }: { children: ReactNode }) {
  return <PhoneShowcase flows={spyWalkthroughs} source="Spy iOS app captures" width={1290} height={2796}>{children}</PhoneShowcase>;
}

export function SevaShowcase({ children }: { children: ReactNode }) {
  return <PhoneShowcase flows={sevaFlows} source="Seva Eats web app · demo data" browserCapture width={430} height={880}>{children}</PhoneShowcase>;
}
