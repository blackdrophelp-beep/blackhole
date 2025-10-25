import express from "express";
import cors from "cors";
import NodeCache from "node-cache";
import axios from "axios";
import instagramScraper from "instagram-scraping";
const InstagramScraper = instagramScraper; // use this to call methods

import pkgYtdl from "ytdl-core";
const ytdl = pkgYtdl;

const app = express();
app.use(cors());
app.use(express.json());

const cache = new NodeCache({ stdTTL: 3600 }); // cache 1 hour

interface ExtractorResponse {
  title: string;
  thumbnail: string;
  links: { href: string; quality: string; type: string }[];
}

// ----------------- Instagram -----------------
app.post("/extract/instagram", async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: "url required" });

  try {
    const cached = cache.get(url) as ExtractorResponse;
    if (cached) return res.json({ source: "cache", ...cached });

    // Instagram oEmbed API
    const apiUrl = `https://graph.facebook.com/v16.0/instagram_oembed?url=${encodeURIComponent(url)}&access_token=${process.env.FB_TOKEN}&omitscript=true`;

    const { data } = await axios.get(apiUrl);

    const info: ExtractorResponse = {
      title: data.title || "Instagram Video",
      thumbnail: data.thumbnail_url || "",
      links: [
        {
          href: data.thumbnail_url || url,
          quality: "HD",
          type: data.type === "video" ? "video" : "image",
        },
      ],
    };

    cache.set(url, info);
    res.json({ source: "extractor", ...info });
  } catch (e: any) {
    console.error("Instagram extraction error:", e.message);
    res.status(500).json({ error: e.message });
  }
});


// ----------------- Facebook -----------------
app.post("/extract/facebook", async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: "url required" });

  try {
    const cached = cache.get(url) as ExtractorResponse;
    if (cached) return res.json({ source: "cache", ...cached });

    // Using Facebook's oEmbed API for public videos
    const fbUrl = `https://www.facebook.com/plugins/video/oembed.json/?url=${encodeURIComponent(url)}`;
    const { data } = await axios.get(fbUrl);

    const info: ExtractorResponse = {
      title: data.title || "Facebook Video",
      thumbnail: data.thumbnail_url || "",
      links: [
        {
          href: data.url || url,
          quality: "HD",
          type: "video",
        },
      ],
    };

    cache.set(url, info);
    res.json({ source: "extractor", ...info });
  } catch (e: any) {
    console.error("Facebook extraction error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ----------------- YouTube -----------------
app.post("/extract/youtube", async (req, res) => {
  const { url } = req.body;
  if (!url || !ytdl.validateURL(url)) return res.status(400).json({ error: "valid url required" });

  try {
    const cached = cache.get(url) as ExtractorResponse;
    if (cached) return res.json({ source: "cache", ...cached });

    const info = await ytdl.getInfo(url);
    const videoFormats = ytdl.filterFormats(info.formats, "videoandaudio");

    const best = videoFormats.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];

    const result: ExtractorResponse = {
      title: info.videoDetails.title,
      thumbnail: info.videoDetails.thumbnails.pop()?.url || "",
      links: [
        {
          href: best.url,
          quality: best.qualityLabel || "HD",
          type: "video",
        },
      ],
    };

    cache.set(url, result);
    res.json({ source: "extractor", ...result });
  } catch (e: any) {
    console.error("YouTube extraction error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ----------------- Test endpoint -----------------
app.get("/", (_, res) => res.send("Video extractor backend running"));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
