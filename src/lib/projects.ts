import type { ShareImage } from "./site";

export type ProjectDemo = {
  duration: number;
  caption: string;
  revision?: number;
  chapters?: { time: number; label: string }[];
};

export type Project = {
  slug: string;
  title: string;
  summary: string;
  year: string;
  gallery?: { src: string; alt: string; caption: string; width?: number; height?: number }[];
  imageCaption?: string;
  demo?: ProjectDemo;
  description: string[];
  image?: string;
  thumbnail?: string;
  thumbnailAlt?: string;
  imageAlt?: string;
  stack: string;
  url?: string;
  urlLabel?: string;
  links?: { label: string; href: string }[];
  imageWidth?: number;
  imageHeight?: number;
  thumbnailWidth?: number;
  thumbnailHeight?: number;
  shareImage?: ShareImage;
  github: string;
};

export const projects: Project[] = [
  {
    slug: "robot",
    year: "2026",
    title: "Robot",
    summary: "Give four robots instructions in English, then watch humanoids play 3-on-3 basketball and badminton in the browser.",
    description: [
      "The shared vision–language–action model takes an English instruction, a 96 × 96 overhead image and the robot’s pose. A frozen MiniLM encoder converts the words into features. A smaller network with 149,450 trainable parameters predicts the skill, references, visual targets and steering. A planner turns longer requests into steps, and a controller moves the chosen body.",
      "I trained the network with supervised examples. The data includes 18,554 labeled instructions, randomized synthetic images, steering targets from a geometric controller and 3,280 frames from eight simulated pick-and-place demonstrations. The language encoder stays fixed while the smaller network learns. Separate optimization tunes walking trajectories in MuJoCo.",
      "At runtime, ONNX Runtime runs the models locally in the browser. MuJoCo simulates the robots and contacts, and Three.js draws the scene. The biped, quadruped, Spot and twin arms share the network but use controllers suited to their bodies.",
      "Basketball and badminton use separate sports controllers. Simulated trials train shot and rebound models and a racket aiming model. The games combine their predictions with scripted movement and physics. The robots use assisted movement and fixed racket grips, and the film shows simulated results.",
    ],
    thumbnail: "/projects/robot/basketball.webp",
    thumbnailAlt: "A G1 robot finishing a dunk over the rim",
    thumbnailWidth: 960,
    thumbnailHeight: 540,
    shareImage: {
      src: "/projects/robot/basketball.webp",
      alt: "Robot playing 3-on-3 basketball",
      width: 960,
      height: 540,
    },
    stack: "TypeScript · Three.js · MuJoCo · ONNX Runtime · PyTorch",
    url: "https://robots.advay.ca/",
    urlLabel: "open simulator",
    links: [{ label: "training notes", href: "https://robots.advay.ca/research" }],
    github: "https://github.com/advayc/robot",
  },
  {
    slug: "slicer",
    year: "2026",
    title: "Slicer",
    summary: "Turn a CAD model into G-code for a 3D printer and preview each layer in your browser.",
    description: [
      "I built Slicer to prepare 3D prints without installing a desktop app. Open a STEP or STL file, choose a printer and filament, then set the layer height, walls and infill.",
      "The coaster in the demo is 4 mm thick. At 0.2 mm per layer, that’s 20 layers. Rewind to the first layer and you can watch the nozzle trace the 37 hexagonal openings one by one.",
      "The Muon3D slicing engine runs locally in a WebAssembly worker, so the model stays on your device. The preview reads the generated G-code to show the path the printer will follow.",
    ],
    demo: {
      duration: 32.6,
      caption: "Follow a honeycomb coaster from the build plate to 73,929 lines of G-code.",
      chapters: [
        { time: 0, label: "Choose a model" },
        { time: 6.9, label: "Printer and filament" },
        { time: 10.9, label: "Scale and walls" },
        { time: 14.1, label: "Slice the plate" },
        { time: 17.7, label: "Follow the nozzle" },
        { time: 24.9, label: "G-code and export" },
      ],
    },
    shareImage: {
      src: "/projects/slicer/share.png",
      alt: "Slicer. A honeycomb coaster separated into print layers.",
      width: 1200,
      height: 630,
    },
    stack: "TypeScript · React · Three.js · WebAssembly",
    url: "https://cad.advay.ca/",
    urlLabel: "open Slicer",
    github: "https://github.com/advayc/slicer",
  },
  {
    slug: "chess-tile-cnn",
    year: "2026",
    title: "BetterTile",
    summary: "Review chess games with Stockfish 19 and turn board screenshots into editable positions in your browser.",
    description: [],
    demo: {
      duration: 68,
      revision: 6,
      caption: "Review Morphy’s Opera Game, compare Stockfish’s lines, then scan a screenshot after 15…Nxd7 and play the mate in two.",
      chapters: [
        { time: 0, label: "Import and review" },
        { time: 12.3, label: "Accuracy" },
        { time: 19.3, label: "Compare lines" },
        { time: 35.7, label: "Scan a screenshot" },
        { time: 47.4, label: "Confirm position" },
        { time: 53, label: "Mate in two" },
      ],
    },
    shareImage: {
      src: "/projects/chess-tile-cnn/share-card.png",
      alt: "BetterTile. Chess analysis in your browser, beside a knight drawn in text.",
      width: 1200,
      height: 630,
    },
    stack: "TypeScript · Next.js · Stockfish · PyTorch · ONNX Runtime Web",
    url: "https://chess.advay.ca/",
    urlLabel: "open BetterTile",
    github: "https://github.com/advayc/chess-classifier",
    links: [
      { label: "technical report (PDF)", href: "https://chess.advay.ca/docs/bettertile-report.pdf" },
      { label: "app on npm", href: "https://www.npmjs.com/package/@advayc/chess-engine" },
    ],
  },
  {
    slug: "focus",
    year: "2026",
    title: "Focus",
    summary: "a study timer that blocks sites and apps, with Spotify beside the countdown.",
    description: [
      "Focus blocks the websites and apps you list for a timed session, then keeps the history on this Mac. In Focus Mode, you can place Spotify beside the countdown and use keyboard shortcuts to control the music and timer. Statistics shows your sessions by week, month, or group. You can export a date range to Apple Calendar.",
    ],
    demo: {
      duration: 45,
      revision: 5,
      caption: "Block Reddit and Messages, then adjust the volume and scrub through Madvillain’s “All Caps” without leaving Focus.",
      chapters: [
        { time: 0, label: "Blocklist" },
        { time: 12, label: "Website block" },
        { time: 17.6, label: "App block" },
        { time: 22.8, label: "Music controls" },
      ],
    },
    stack: "Swift · SwiftUI · Rust · Raycast",
    url: "/focus.html",
    urlLabel: "Focus website",
    github: "https://github.com/advayc/focus",
  },
  {
    slug: "wrapped",
    year: "2026",
    title: "wrapped",
    summary: "spotify wrapped, for your messages.",
    description: [
      "Wrapped turns your iMessage history into a private, browser-based recap for macOS. It is written in Go, and your message data stays on your Mac.",
    ],
    demo: {
      duration: 19.2,
      caption: "a year of sample messages, from the activity heatmap to a shareable recap",
    },
    stack: "Go · local web interface",
    github: "https://github.com/advayc/wrapped",
  },
  {
    slug: "seva-eats",
    year: "2026",
    title: "Seva Eats",
    summary: "Free langar from gurdwara kitchens, delivered by volunteers.",
    description: [
      "Seva Eats makes langar, the free community meal served at gurdwaras, easier to access. Families can choose a hub and meals, specify a handoff, and see the status of their request. Volunteers have a separate view for picking up meals, visiting stops, and recording deliveries.",
      "I worked on Seva Eats with a friend in spring 2026. My work focused on onboarding and route optimization, from helping people find the right path through the app to shortening a volunteer’s trip between drop-offs.",
    ],
    demo: {
      duration: 31.2,
      caption: "a sample meal request in Mississauga, followed by a volunteer’s pickup and first delivery",
    },
    image: "/projects/seva-banner.png",
    imageAlt: "Seva Eats — food, community, service",
    imageWidth: 1920,
    imageHeight: 1080,
    stack: "Expo · React Native · Next.js · TypeScript · Supabase",
    url: "https://sevaeats.vercel.app/",
    urlLabel: "open web app",
    github: "https://github.com/Seva-Eats/seva-eats",
    links: [{ label: "web GitHub", href: "https://github.com/Seva-Eats/seva-web" }],
  },
  {
    slug: "gq-atlas",
    year: "2026",
    title: "GQ Atlas",
    summary: "An interactive climate atlas for exploring regional change with NASA and NOAA data.",
    description: [
      "We built GQ Atlas as The Sonic Waves for the 2026 NASA Space Apps Challenge. You can search a city or coordinates, switch between a globe and a flat map, and compare temperature, rainfall, sea ice, and other Earth science variables across regions and years.",
      "Python converts the source NetCDF files into compact grids. The browser uses those same grids for maps and charts and lets you download a place’s measurements and fitted trend.",
      "GQ Atlas was my second NASA Space Apps Challenge win, following GQ Planets in 2025.",
    ],
    demo: {
      duration: 19.2,
      caption: "find Toronto, read the temperature trend, and rotate the precipitation globe",
    },
    image: "/projects/gq-atlas-cover.png",
    imageAlt: "Earth Trend Atlas — see how the climate has changed where you live",
    imageWidth: 1200,
    imageHeight: 630,
    stack: "JavaScript · D3 Geo · Canvas · Python",
    url: "https://space.advay.ca/",
    urlLabel: "open the atlas",
    github: "https://github.com/advayc/space-apps",
    links: [{ label: "technical paper (PDF)", href: "https://space.advay.ca/assets/gq-atlas-guide.pdf" }],
  },
  {
    slug: "ib-psychology",
    year: "2026",
    title: "IB Psychology",
    summary: "A classroom app that lets instructors pair students and swap partners in real time.",
    description: [
      "I built this for an IB Psychology seminar on schizophrenia. Students scan a QR code and enter their names. Once two people join the lobby, the instructor can start a round from the admin dashboard. Each phone shows a partner and a question to discuss.",
      "The instructor can swap two students without changing the question, or reshuffle the whole class and move to the next of six prompts.",
    ],
    demo: {
      duration: 40.8,
      caption: "Watch the admin dashboard and Maya’s phone update side by side during a four-person sample session.",
      chapters: [
        { time: 0, label: "Join the lobby" },
        { time: 8.4, label: "Start a round" },
        { time: 14.4, label: "Change a pair" },
        { time: 21.6, label: "Switch partners" },
        { time: 27, label: "Reset session" },
        { time: 32.4, label: "Study guide" },
      ],
    },
    shareImage: {
      src: "/projects/ib-psychology/share.png",
      alt: "IB Psychology. The instructor’s pairings and a student’s discussion prompt.",
      width: 1200,
      height: 630,
    },
    stack: "React · Vite · Neon Postgres",
    url: "https://psych.advay.ca/",
    urlLabel: "open the seminar",
    github: "https://github.com/advayc/psychproj",
  },
  {
    slug: "gfss-calendar",
    year: "2025",
    title: "gfss calendar",
    summary: "one place for everything happening at school.",
    description: [
      "GFSS Calendar puts club meetings and school events in one place. Clubs can post dates, and students can see what is happening across the school.",
      "I built it in late 2025 after seeing students miss meetings and clubs struggle to plan around each other. My school used it, and it reached more than 1,000 monthly active users.",
    ],
    demo: {
      duration: 38.4,
      revision: 3,
      caption: "Browse a sample school calendar, then schedule three Code Jam meetings in the admin portal.",
      chapters: [
        { time: 0, label: "Club meetings" },
        { time: 9.6, label: "Week view" },
        { time: 16.8, label: "Admin portal" },
        { time: 32.4, label: "Published event" },
      ],
    },
    stack: "Next.js · TypeScript",
    url: "https://clubs.advay.ca/",
    github: "https://github.com/advayc/gfsscalender",
  },
  {
    slug: "gq-planets",
    year: "2025",
    title: "gq planets",
    summary: "testing NASA mission data for promising exoplanets.",
    description: [
      "GQ Planets was our NASA Space Apps project: a web app that uses Kepler, K2, and TESS observations to flag possible exoplanets. We trained a classifier on 18,413 records and made it possible to check one candidate or a whole CSV.",
    ],
    links: [
      { label: "NASA Space Apps submission", href: "https://www.spaceappschallenge.org/2025/find-a-team/the-sonic-waves/?tab=project" },
    ],
    demo: {
      duration: 21.6,
      caption: "classify three sample rows from a CSV, then explore the model’s evaluation charts",
    },
    stack: "Python · PyTorch",
    github: "https://github.com/DeadUser123/Space-APPS-Hackathon",
  },
  {
    slug: "sitemaker",
    year: "2025",
    title: "sitemaker",
    summary: "from a résumé to a personal website.",
    description: [
      "Sitemaker turns a résumé into a personal website with pages for experience, skills, and projects.",
      "I built it in summer 2025. It includes theme presets and pages you can deploy as your own site.",
    ],
    demo: {
      duration: 19.2,
      caption: "a sample résumé becomes a personal site with a new theme and a downloadable HTML file",
    },
    stack: "Next.js · TypeScript",
    url: "https://sitemaker.advay.ca/",
    github: "https://github.com/advayc/sitemaker",
  },
  {
    slug: "67-detector",
    year: "2025",
    title: "67 detector",
    summary: "hand gestures, reaction images, and drawing in the air.",
    description: [
      "An Instagram reel used hand gestures to trigger reaction images, so I made a 67 detector and an air-drawing program with OpenCV.",
      "I showed the project at my IB Theory of Knowledge exhibition in November 2025. It was voted the winner, and I presented it to 150 people in the library.",
    ],
    demo: {
      duration: 21.6,
      caption: "simulated hand movements drive the OpenCV drawing app, with blue for the left hand and red for the right",
    },
    thumbnail: "/projects/67-exhibition.png",
    thumbnailAlt: "Advay presenting the drawing program at the TOK exhibition",
    image: "/projects/67-drawing.jpeg",
    imageWidth: 664,
    imageHeight: 1182,
    thumbnailWidth: 1400,
    thumbnailHeight: 803,
    imageAlt: "OpenCV drawing program running on a laptop at the exhibition",
    imageCaption: "the drawing program at my IB TOK exhibition · november 2025",
    gallery: [
      {
        src: "/projects/67-exhibition.png",
        alt: "Advay presenting to students in the school library",
        caption: "presenting to 150 people in the library",
        width: 1400,
        height: 803,
      },
    ],
    stack: "Python · OpenCV",
    github: "https://github.com/advayc/67-detector",
  },
  {
    slug: "nums",
    year: "2025",
    title: "nums",
    summary: "a small Go API for page views, downloads, and badges.",
    description: [
      "Nums is an open-source hit counter and badge API. A Go server handles `/hit` and `/count`, and Redis stores the counts without tracking visitors.",
      "I built it in summer 2025, and it counts visits on this site. The interactive demo below shows the API in use. The docs cover live requests and server-side tokens.",
    ],
    demo: {
      duration: 24,
      caption: "send a local sample hit, then read a live count and its badge data from the Go API",
    },
    stack: "Go",
    links: [
      { label: "API reference", href: "https://docs.advay.ca/api-reference/introduction" },
    ],
    github: "https://github.com/advayc/nums",
  },
  {
    slug: "spy",
    year: "2025",
    title: "spy",
    summary: "an open-source party game for your phone.",
    description: [
      "Spy is a phone version of the imposter game for a group in the same room.",
      "My friends and I played imposter at lunch on the first day of grade 12. I learned iOS development that week and shipped the app to the App Store the following week.",
    ],
    demo: {
      duration: 21.6,
      caption: "set up a four-player round and see what Jose and Kevin each learn from their private cards",
    },
    stack: "React Native · TypeScript",
    url: "https://spy.advay.ca/",
    github: "https://github.com/advayc/spy",
  },
  {
    slug: "miway-leaderboard",
    year: "2026",
    title: "miway leaderboard",
    summary: "a live look at Mississauga’s buses.",
    description: ["A live leaderboard that ranks MiWay bus routes by their average speed from the transit feed."],
    demo: {
      duration: 19.2,
      caption: "follow the 110N University Express from the leaderboard to its route using recorded transit data",
    },
    stack: "TypeScript · Transit API",
    url: "https://miway.advay.ca/",
    github: "https://github.com/advayc/miway-leaderboard",
  },
];
