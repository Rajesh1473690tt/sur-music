# Sur Music (Vercel)

গানের সোর্স:
- **Audius** (ফ্রি ওপেন API, কী লাগে না) – ব্রাউজার থেকে সরাসরি
- **YouTube / Spotify / অন্যান্য** – `api/sur.js` সার্ভারলেস ফাংশনের মাধ্যমে (nexray, azbry, jerrycoder, xrina, jawad)

## কী কী করা যায়
- সার্চ করলে Audius + YouTube/Spotify দুই জায়গা থেকেই রেজাল্ট আসে
- সার্চ বক্সে YouTube বা Facebook লিংক পেস্ট করলে সরাসরি চলে
- ✨ AI সাজেস্ট (xrina GPT) – "sad bangla songs" লিখে বাটন চাপুন
- গানের ⋮ মেনু থেকে MP3 / ভিডিও লিংক
- কোনো লিংক বন্ধ হলে নিজে থেকে অন্য সোর্সে চেষ্টা করে

## সোর্স বদলাতে
`api/sur.js` এর ওপরের `SRC` অবজেক্টে সব URL আছে। নতুন এপিআই যোগ করতে সেখানে এক লাইন + `op` এর তালিকায় বসান।

## ডিপ্লয়
Vercel-এ রিপো Import করুন, Framework: Other। Environment Variable লাগবে না।
