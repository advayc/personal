import type { PhoneFlow, PhoneScreen } from "./PhoneShowcase";

function screen(name: string, title: string, detail: string, tap?: PhoneScreen["tap"]): PhoneScreen {
  return { src: `/projects/spy/${name}.webp`, title, detail, ...(tap && { tap }) };
}

const home = screen("home", "Pick a game", "Spy is a pass-the-phone game for groups of three or more. The home screen opens either mode and both topic libraries.");

export const spyWalkthroughs: readonly PhoneFlow[] = [
  {
    title: "Guess the Spy",
    screens: [
      {
        ...home,
        tap: { label: "Open Guess the Spy", left: 8, top: 55, width: 41, height: 13 },
      },
      screen("classic-roster", "Add your players", "Set up the group on one phone. A round can have between 3 and 15 players."),
      screen("classic-options", "Choose the topic", "Pick a category, set the number of spies, and choose a round timer. The app draws the secret topic from the category you select.", {
        label: "Start the round", left: 5, top: 84, width: 90, height: 9,
      }),
      screen("classic-round", "Pass the phone", "Each person selects their card to privately see their role. The timer keeps the discussion moving.", {
        label: "Open Jose’s card", left: 11, top: 50, width: 38, height: 15,
      }),
      screen("classic-word-private", "See the secret word", "A regular player sees the same secret word as the rest of the group. Close the card before passing the phone.", {
        label: "Close the private card", left: 38, top: 89, width: 25, height: 7,
      }),
      screen("classic-next-player", "Hand off to the next player", "The secret is hidden again. The next player opens their own card.", {
        label: "Open Kevin’s card", left: 52, top: 34, width: 39, height: 15,
      }),
      screen("classic-spy-private", "See the spy’s side", "The spy learns their role. The group asks questions, the spy tries to blend in, and the players decide who they suspect aloud."),
    ],
  },
  {
    title: "Range Game",
    screens: [
      {
        ...home,
        tap: { label: "Open Range Game", left: 51, top: 55, width: 41, height: 13 },
      },
      screen("range-players", "Set up Range Game", "This mode swaps the shared word for a numerical question and gives the spies a target range."),
      screen("range-options", "Choose a question category", "Select a timer, spy count, and a category such as Life Events. The app draws a prompt from that category.", {
        label: "Start Range Game", left: 5, top: 84, width: 90, height: 9,
      }),
      screen("range-round", "Open each player’s card", "Players open their prompt in turn. Keep the screen private until everyone has checked their card.", {
        label: "Open Fed’s card", left: 52, top: 34, width: 39, height: 14,
      }),
      screen("range-prompt-private", "Read the question", "Regular players get the same question. Here, they are asked how old they were when they bought their first car.", {
        label: "Close the question", left: 38, top: 89, width: 25, height: 7,
      }),
      screen("range-next-player", "Pass the phone again", "Close the prompt before giving the phone to the next player.", {
        label: "Open the next player’s card", left: 52, top: 50, width: 39, height: 15,
      }),
      screen("range-target-private", "See the target range", "A spy sees a range of 16–35. Everyone gives a numerical answer, then the group tries to spot who worked from the range."),
    ],
  },
  {
    title: "Topics & settings",
    screens: [
      screen("classic-topics", "Browse Guess the Spy topics", "The classic mode includes categories such as locations, movies, sports, and music. Edit existing sets or add your own."),
      screen("range-topics", "Browse Range Game questions", "Range Game has its own library. Open a category to browse the questions, or add a custom category."),
      screen("settings-rules", "Set house rules", "Choose a default mode, enable or disable character roles, and set the rules for timers and spy counts."),
      screen("settings-guide", "Review the rules", "The in-app guide describes setup and gameplay for a group learning the two modes."),
      screen("settings-theme", "Change the look", "Settings let you change the app’s accent color and choose light or dark mode."),
      screen("home-green", "Preview another color scheme", "The selected accent carries through the home screen and controls."),
    ],
  },
];
