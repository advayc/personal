export type Project = {
  slug: string;
  title: string;
  summary: string;
  year: string;
  gallery?: { src: string; alt: string; caption: string; width?: number; height?: number }[];
  imageCaption?: string;
  animated?: boolean;
  description: string[];
  image?: string;
  thumbnail?: string;
  imageAlt?: string;
  stack: string;
  url?: string;
  urlLabel?: string;
  links?: { label: string; href: string }[];
  githubLabel?: string;
  imageWidth?: number;
  imageHeight?: number;
  thumbnailWidth?: number;
  thumbnailHeight?: number;
  github: string;
};

export const projects: Project[] = [
  {
    slug: "chess-tile-cnn",
    year: "2026",
    title: "Chess Engine & BetterTile",
    summary: "Analyze positions, review games, and read chessboard screenshots with a custom neural network.",
    description: [
      "Chess Engine uses Stockfish 19 to analyze positions and review games. Import a Chess.com or Lichess username or game link, paste PGN, or load a PGN file to explore moves, engine lines, accuracy, and game results.",
      "Position analysis accepts a screenshot, FEN, PGN, or a manually arranged board. BetterTile locates the board and classifies 64 grayscale tiles in a browser worker. Check the detected pieces, castling rights, and side to move before analysis.",
      "I trained the network from scratch on rendered chess pieces and varied the backgrounds, crop offsets, and lighting. The first convolution finds local patterns in a 32 × 32 tile. More convolutions combine those patterns, and two pooling steps shrink the grid to 4 × 4. A small dense layer turns the features into 13 scores, one for empty and one for each piece and color.",
      "In a historical benchmark using Fenshot as board finder, the model read 145 of 155 boards exactly, compared with 123 for Fenshot's classifier. The median paired warm scan was 2.84× faster with the same board finder. It flagged all 10 of its incorrect reads. XKCD pieces still caused most of the errors.",
    ],
    image: "/projects/chess-tile-cnn/scan.gif",
    imageWidth: 800,
    imageHeight: 476,
    animated: true,
    thumbnail: "/projects/chess-tile-cnn/scan.png",
    thumbnailWidth: 800,
    thumbnailHeight: 476,
    imageAlt: "Chess Engine scans a board, suggests a move, and reviews an imported Chess.com game",
    imageCaption: "Screenshot analysis and a Chess.com game review in the engine.",
    gallery: [{
      src: "/projects/chess-tile-cnn/network.png",
      alt: "A white knight tile passes through three stacks of feature maps into 13 class probabilities",
      caption: "Intermediate activations from the released model.",
      width: 1280,
      height: 482,
    }],
    stack: "PyTorch · ONNX · WebAssembly · TypeScript",
    github: "https://github.com/advayc/chess-classifier",
    links: [
      { label: "paper (PDF)", href: "/projects/chess-tile-cnn/report.pdf" },
      { label: "LaTeX source", href: "https://github.com/advayc/chess-classifier/blob/f9dc66cdbb8f41f70bf352383350d4119017a5bb/docs/vision/report.tex" },
      { label: "engine npm package", href: "https://www.npmjs.com/package/@advayc/chess-engine" },
      { label: "model on Hugging Face", href: "https://huggingface.co/advaycc/bettertile-chess-classifier" },
      { label: "BetterTile package", href: "https://github.com/advayc/chess-classifier/releases/download/chess-tile-cnn-v0.2.0/advayc-bettertile-0.2.0.tgz" },
      { label: "vision benchmarks", href: "https://github.com/advayc/chess-classifier/tree/main/docs/vision" },
      { label: "timed comparison", href: "https://github.com/advayc/chess-classifier/releases/download/chess-tile-cnn-v0.2.0/chess-tile-cnn-social.mp4" },
    ],
  },
  {
    slug: "wrapped",
    year: "2026",
    title: "wrapped",
    summary: "spotify wrapped, for your messages.",
    description: [
      "Wrapped turns your iMessage history into a private, browser-based recap for macOS. It is written in Go, and your message data stays on your Mac.",
    ],
    image: "/projects/wrapped-demo.png",
    imageWidth: 1920,
    imageHeight: 1080,
    imageAlt: "Wrapped message statistics interface with sample data",
    imageCaption: "the actual Wrapped interface, rendered with sample data",
    stack: "Go · local web interface",
    github: "https://github.com/advayc/wrapped",
  },
  {
    slug: "focus",
    year: "2026",
    title: "Focus",
    summary: "a study timer that blocks sites and apps, with Spotify beside the countdown.",
    description: [
      "Focus blocks the websites and apps you list for a timed session, then keeps the history on this Mac. Focus Mode puts a large countdown ring on screen and the current Spotify track underneath, with play, pause, skip, seek, lyrics, and the queue. Statistics keeps the week and month on this Mac, and a date range can go to Apple Calendar.",
    ],
    thumbnail: "/projects/focus.png",
    thumbnailWidth: 1832,
    thumbnailHeight: 876,
    image: "/projects/focus-demo-hq.gif",
    imageWidth: 1400,
    imageHeight: 787,
    animated: true,
    imageCaption: "the real app in demo mode, with example sessions",
    imageAlt: "Focus Mode countdown with the example Study playlist, then a week of example sessions",
    stack: "Swift · SwiftUI · Rust · Raycast",
    github: "https://github.com/advayc/focus",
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
    thumbnail: "/projects/seva-eats/cover.webp",
    thumbnailWidth: 900,
    thumbnailHeight: 550,
    imageAlt: "Seva Eats meal selection and onboarding role screens",
    stack: "Expo · React Native · Next.js · TypeScript · Supabase",
    url: "https://sevaeats.vercel.app/",
    urlLabel: "open web app",
    github: "https://github.com/Seva-Eats/seva-eats",
    githubLabel: "iOS code",
    links: [{ label: "web code", href: "https://github.com/Seva-Eats/seva-web" }],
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
    thumbnail: "/projects/gq-atlas/overview.webp",
    thumbnailWidth: 1920,
    thumbnailHeight: 1085,
    imageAlt: "GQ Atlas landing page with the global temperature timeline",
    stack: "JavaScript · D3 Geo · Canvas · Python",
    url: "https://space.advay.ca/",
    urlLabel: "open the atlas",
    github: "https://github.com/advayc/space-apps",
    links: [{ label: "technical paper (PDF)", href: "https://space.advay.ca/assets/gq-atlas-guide.pdf" }],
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
    image: "/projects/gfss-calendar-demo.png",
    imageWidth: 1440,
    imageHeight: 1000,
    imageAlt: "GFSS Calendar showing school club events",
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
    image: "/projects/gq-planets.png",
    imageAlt: "GQ Planets exoplanet classification interface",
    imageWidth: 1722,
    imageHeight: 956,
    stack: "Python · PyTorch",
    github: "https://github.com/DeadUser123/Space-APPS-Hackathon",
    imageCaption: "GQ Planets · project interface",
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
    image: "/projects/sitemaker-demo.png",
    imageWidth: 800,
    imageHeight: 446,
    thumbnailWidth: 1440,
    thumbnailHeight: 1000,
    imageAlt: "Sitemaker résumé upload screen",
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
    thumbnail: "/projects/67-exhibition.png",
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
      "I built it in summer 2025, and it counts visits on this site. The demo below shows the API in use; the docs cover live requests and server-side tokens.",
    ],
    image: "/projects/nums.png",
    imageAlt: "Nums page-view counter project preview",
    imageWidth: 1440,
    imageHeight: 1000,
    stack: "Go",
    links: [
      { label: "API reference", href: "https://docs.advay.ca/api-reference/introduction" },
    ],
    github: "https://github.com/advayc/nums",
    githubLabel: "GitHub repository",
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
    thumbnail: "/projects/spy-icon.png",
    thumbnailWidth: 1024,
    thumbnailHeight: 1024,
    imageAlt: "Spy app icon with an eye on a blue background",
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
    image: "/projects/miway-leaderboard-demo.webp",
    animated: true,
    imageAlt: "MiWay live bus leaderboard",
    imageWidth: 800,
    imageHeight: 878,
    imageCaption: "five seconds on the live page · hover a speed to see m/s",
    stack: "TypeScript · Transit API",
    url: "https://miway.advay.ca/",
    github: "https://github.com/advayc/miway-leaderboard",
  },
];
