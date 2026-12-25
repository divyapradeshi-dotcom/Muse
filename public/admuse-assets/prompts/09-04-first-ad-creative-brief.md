# 09-04 | Smarter ads with Cloudinary AI Vision

> Not shown in the video. Optional, but highly recommended.
> Run it right after 09-03, before moving on to lesson 10.

Right now AdMuse makes ads from whatever you type. With this step, Cloudinary AI Vision reads
your product photo once (what it is, what kind of product, colors, material), and AdMuse turns
that into a proper creative brief for the image model. Even an empty prompt, or just
"instagram", gives you a real, art directed ad with a designed headline, and each variation
takes a different creative direction.

It doesn't change how jobs run, retry or charge credits, and if AI Vision is off or fails,
ads still generate exactly as before. The rest of the course works either way.

## Before you run it

How to Enable Cloudinary AI Vision

1. Sign in to your Cloudinary Console.
2. Open Add-ons from the sidebar. If you don’t see it, go to Settings → Add-ons.
3. Find and select Cloudinary AI Vision.
4. Choose a plan. You can start with the Free plan.
5. Click Install Add-on to activate it


## Our answers to the agent's questions

- **When to read the photo:** right after upload, in the background. If the read isn't ready,
  the job tries once with a short timeout, then goes ahead without it.
- **Kinds of product:** a short fixed list, anything else becomes "other".
- **Empty prompt:** allowed when there's a photo. Typed prompts stay capped at 500 characters.
- **Where it's stored:** the read on the photo's Asset row, the sent prompt and template
  version on Generation, in one migration.
- **Platform words** (Instagram, poster, billboard): removed from the prompt and turned into
  placement direction, so the model never draws the platform itself.
- **Variety:** a creative territory and copy voice per variation, seeded by the press, so a
  retry gets the same ones.
- **Headline:** designed by the model, words in "quotes" used exactly.
- **Testing:** test the prompt builder without Cloudinary using sample reads, plus one real
  test of 4 generations.

Before approving the plan, check that AI Vision is only called from the server, outside any
transaction, with its answer validated against a schema, and that a failed read never blocks
an ad.

## Test it

Try the same prompt you used before, then a short one like "instagram", then no text at all,
on both product photos. Compare against your earlier ads.

---

## Prompt

Make every ad a real, art directed ad even when the user types nothing or only names a platform. Right after a product photo is uploaded, use Cloudinary AI Vision to read it once and store what the product is, what kind of product it is, and its colors and material, checked against a schema before we keep it. Build each prompt on the server as a creative brief for GPT Image 2.5 that asks it to find the strongest truth about this product, turn it into one simple and unexpected idea, and execute it as a finished ad with a designed headline, while keeping the product exactly as photographed including its own label and logo. Whatever the user typed always leads, platform names like Instagram only set where the ad runs, and words in quotes become the headline exactly. Give each variation its own creative territory and copy voice, never invent prices, claims or brand names, keep the headline and product inside the area every size keeps, and save the exact prompt and the template version with each image. If the read fails or isn't ready, ads still generate without it.