// Run with Node 24 and ffprobe after exporting new project videos.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { closeSync, openSync, readSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { projects } from "../src/lib/projects.ts";

const fullSize = [1920, 1080];
const previewSize = [768, 432];
const asset = (file) => fileURLToPath(new URL("../public/projects/" + file, import.meta.url));

function probe(file, entries) {
  return JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-show_entries", entries, "-of", "json", asset(file),
  ], { encoding: "utf8" }));
}

function checkPoster(file, [width, height]) {
  const { streams } = probe(file, "stream=codec_name,width,height");
  assert.deepEqual(streams, [{ codec_name: "webp", width, height }], file);
}

function checkVideo(file, duration, frameRate = 60) {
  const preview = duration === undefined;
  const { streams, packets } = probe(file,
    "stream=index,codec_name,width,height,pix_fmt,avg_frame_rate,duration,channels,sample_rate:packet=stream_index,pts_time",
  );
  const video = streams.find((s) => s.codec_name === "h264");
  assert.ok(video, file + " must have an H.264 video track");
  assert.deepEqual([video.width, video.height], preview ? previewSize : fullSize, file);
  assert.equal(video.pix_fmt, "yuv420p", file);
  assert.equal(video.avg_frame_rate, `${frameRate}/1`, file);

  // An average frame rate can hide gaps. Check the presentation time of every frame.
  const times = packets.filter((p) => p.stream_index === video.index)
    .map((p) => Number(p.pts_time)).sort((a, b) => a - b);
  assert.equal(times.length, Math.round(Number(video.duration) * frameRate), file);
  times.forEach((time, i) => {
    assert.ok(Math.abs(time - i / frameRate) < 0.00001, file + " has uneven timing at frame " + i);
  });
  assert.equal(streams.length, preview ? 1 : 2, file);
  if (!preview) {
    const audio = streams.find((s) => s.codec_name === "aac");
    assert.ok(audio && audio.channels === 2 && audio.sample_rate === "48000", file + " needs stereo AAC");
    assert.equal(times.length, Math.round(duration * frameRate), file + " duration disagrees with the site");
    assert.ok(Math.abs(Number(audio.duration) - duration) <= 1 / frameRate, file + " audio duration mismatch");
  }

  // The player needs the MP4 index before the movie data to start streaming.
  const header = Buffer.alloc(256 * 1024);
  const fd = openSync(asset(file), "r");
  try {
    readSync(fd, header);
  } finally {
    closeSync(fd);
  }
  const index = header.indexOf("moov");
  assert.ok(index >= 0 && index < header.indexOf("mdat"), file + " needs faststart");
  return times.length;
}

const demos = projects.filter((project) => project.demo);
let frames = 0;
for (const { slug, demo } of demos) {
  if (demo.chapters) {
    assert.equal(demo.chapters[0]?.time, 0, slug + " chapters must start at zero");
    let previous = -1;
    for (const { time, label } of demo.chapters) {
      assert.ok(time > previous && time < demo.duration, slug + " has an invalid chapter time");
      assert.ok(label.trim(), slug + " has an empty chapter label");
      previous = time;
    }
  }
  frames += checkVideo(slug + "-demo.mp4", demo.duration);
  frames += checkVideo(slug + "-preview.mp4");
  checkPoster(slug + "-poster.webp", fullSize);
  checkPoster(slug + "-thumb.webp", previewSize);
}

const chess = "chess-tile-cnn/";
frames += checkVideo(chess + "three-reader-comparison.mp4", 25, 30);
checkPoster(chess + "three-reader-comparison-poster.webp", fullSize);
console.log(`Checked ${demos.length + 1} demos, ${demos.length} silent previews, all posters and ${frames} frames.`);
