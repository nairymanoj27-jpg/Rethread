# Demo script (about 7 minutes)

**Before you present:** Admin → Demo Controls → type `RESET`. If anyone will scan the QR with a phone, either open the app at `http://<laptop-LAN-IP>:5173`, or start a public tunnel. Use the optimised build, because the dev server sends ~200 module files and the free ngrok tunnel drops them (ERR_NGROK_3004):
`docker compose --profile public up -d --build web-public`, then `ngrok http 127.0.0.1:4173`. Open the app at the ngrok URL; one tunnel is enough because `/api` is proxied. The QR code uses whichever address the app is opened on. Have the denim demo product ready as a fallback: Products → "Patchwork Denim Pouch (demo)".

| # | Log in as | Do | Say |
|---|---|---|---|
| 1 | `household` | Overview → Inventory → open the 2 kg blue cotton lot. Optionally show Add Material. | "The household listed 2 kg (A). The tailor has 2 kg at the shop (B) and 2 kg at the workroom (C). Every listing is at least 2 kg, and an NGO pickup needs at least 5 kg. Fabric is *supplier declared*." |
| 2 | `ngo2` | Request Material. The form is prefilled: cotton, blue/red, large/medium patch, clean and dry, 5000 g. Click Create. | "Demand comes first." |
| 3 | — | On the request page, the Smart matching table appears. | Point at the scores and explanations, the excluded lots (stained, wet, wrong fabric), and *Would take*: 2000 + 2000 + 1000. "Rule-based and explainable, not ML." |
| 4 | — | Click **Reserve 5 kg & schedule collection**. | "One DB transaction with row locks. Another request can't take these grams (tested with concurrent threads)." The green notice shows the batch code and the auto-assigned collector. |
| 5 | `admin` (optional) | Collections → open the batch and look at the assignment details. | "Collector 2 was rejected for capacity (4 kg). Collector 1 has the capacity and the shortest route." |
| 6 | `collector1` | My Pickups → open the batch. Show the map with *Suggested route (nearest-neighbour heuristic)*. For each stop: Mark arrived → enter actual weight (e.g. 1850 for a 2000 g stop, with a reason) → Confirm collected. | "Supplier estimate is never overwritten. A discrepancy over 5% needs a reason." |
| 7 | `ngo1` | Hub Receiving → batch → Confirm received for each stop (e.g. 1820) → **Finalise receiving**. | "The collector can't confirm their own receipt (separation of duties)." |
| 8 | `ngo1` (Processing section) | Inspection Queue → PRC batch → enter usable/rejected/loss per source. The mass-balance indicator turns green. Choose rejection reasons → Complete. | "input = usable + rejected + loss, enforced by a DB constraint. The material is now *processor verified*." |
| 9 | `ngo2` | Request page → **Create product from this material** → Patchwork Tote Bag, 2000 g → Create. | The QR code appears. |
| 10 | Anyone / phone | Scan the QR or click *Open material passport*. | "Public, no login. Three sources at locality level only, all the recorded weights, the milestones, and no names, addresses or phones." |
| 11 | Logged out | **Shop** → Clothing → Hand-stitched Patchwork Kurta → Buy now → address → UPI → Pay. | "Made by trainees of a rehabilitation centre. Every item has the same QR passport. Payment is simulated: we never ask for card details." |
| 12 | `ngo3`, then `admin` | Sales → the order is there with the address → **Mark shipped**. Then Admin → Orders. | "The maker ships, so only the maker and admin see the address. Admin pages refresh live, and stock can't be oversold (a DB constraint, tested with two concurrent buyers)." |
| 13 | Logged out | **Impact** page. | "₹ paid to households and tailors, computed only from hub-confirmed weight." |

**Month-end pickup round (supply-driven alternative to steps 2–8):**

| # | Log in as | Do | Say |
|---|---|---|---|
| A | `admin` | **Collectors & pickups** → tick 3 lots on the map/table (6 kg) → collector *Automatic* → **Activate pickup batch**. | "Listings wait until there is at least 5 kg. One click sends the round to the nearest collector with capacity." |
| B | `collector1` | **My pickups** → the new batch → map, addresses and phone numbers → **Mark arrived** → weight → **Confirm collected** at each stop. | "Each doorstep weight updates stock immediately; every other screen picks it up within 5 seconds." |
| C | `ngo1` | **Hub receiving** → confirm weights → **Finalise**, then **Processing** → usable / rejected / loss → Complete. | "The hub weighs again; the collector cannot confirm their own pickup." |
| D | `ngo3` | **Hub stock** → **Claim this stock** → **Create shop listing** → title, price, photo → **Publish**. | "The rehab centre claims the fabric and lists what its trainees made. The QR code is created instantly." |

Closing line: *"A maker's demand activated three fragmented sources, combined them into one pickup, and produced a product with a traceable journey."*

**If something breaks live:** run `python scripts/demo_smoke.py --base http://localhost:5173 --reset` (it drives the same 10 steps over HTTP in a few seconds), or show the seeded denim product's passport.
