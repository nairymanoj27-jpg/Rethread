# Demo script (about 7 minutes)

**Before you present:** Admin → Demo Controls → type `RESET`. If anyone will scan the QR with a phone, either open the app at `http://<laptop-LAN-IP>:5173`, or start a public tunnel. Use the optimised build, because the dev server sends ~200 module files and the free ngrok tunnel drops them (ERR_NGROK_3004):
`docker compose --profile public up -d --build web-public`, then `ngrok http 127.0.0.1:4173`. Open the app at the ngrok URL; one tunnel is enough because `/api` is proxied. The QR code uses whichever address the app is opened on. Have the denim demo product ready as a fallback: Products → "Patchwork Denim Pouch (demo)".

| # | Log in as | Do | Say |
|---|---|---|---|
| 1 | `seller.asha` | Overview → Inventory → open the 2 kg blue cotton lot. Optionally show Add Material. | "Supplier A listed 2 kg. Ravi Tailors (B) has 1 kg and Meena Stitch Works (C) has 2 kg. Fabric is *supplier declared*." |
| 2 | `maker.priya` | Request Material. The form is prefilled: cotton, blue/red, large/medium patch, clean and dry, 5000 g. Click Create. | "Demand comes first." |
| 3 | — | On the request page, the Smart matching table appears. | Point at the scores and explanations, the excluded lots (stained, wet, wrong fabric), and *Would take*: 2000 + 2000 + 1000. "Rule-based and explainable, not ML." |
| 4 | — | Click **Reserve 5 kg & schedule collection**. | "One DB transaction with row locks. Another request can't take these grams (tested with concurrent threads)." The green notice shows the batch code and the auto-assigned collector. |
| 5 | `admin` (optional) | Collections → open the batch and look at the assignment details. | "Sana was rejected for capacity (3 kg), Dev is unavailable, and the pending NGO's collector is never considered. Arjun has the shortest route." |
| 6 | `collector.arjun` | My Pickups → open the batch. Show the map with *Suggested route (nearest-neighbour heuristic)*. For each stop: Mark arrived → enter actual weight (e.g. 1850 for a 2000 g stop, with a reason) → Confirm collected. | "Supplier estimate is never overwritten. A discrepancy over 5% needs a reason." |
| 7 | `ngo.manager` | Hub Receiving → batch → Confirm received for each stop (e.g. 1820) → **Finalise receiving**. | "The collector can't confirm their own receipt (separation of duties)." |
| 8 | `processor.lakshmi` | Inspection Queue → PRC batch → enter usable/rejected/loss per source. The mass-balance indicator turns green. Choose rejection reasons → Complete. | "input = usable + rejected + loss, enforced by a DB constraint. The material is now *processor verified*." |
| 9 | `maker.priya` | Request page → **Create product from this material** → Patchwork Tote Bag, 2000 g → Create. | The QR code appears. |
| 10 | Anyone / phone | Scan the QR or click *Open material passport*. | "Public, no login. Three sources at locality level only, all the recorded weights, the milestones, and no names, addresses or phones." |

Closing line: *"A maker's demand activated three fragmented sources, combined them into one pickup, and produced a product with a traceable journey."*

**If something breaks live:** run `python scripts/demo_smoke.py --base http://localhost:5173 --reset` (it drives the same 10 steps over HTTP in a few seconds), or show the seeded denim product's passport.
