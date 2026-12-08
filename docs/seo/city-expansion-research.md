# City page expansion: Tier 1 and Tier 2 cities in India (research, 2026-12-08)

Research done before writing any page. Nothing here is built yet.

## 1. Which list counts as "Tier 1" and "Tier 2"

India has no single official "tier" list for marketing. The standard reference is the Government of India's House Rent Allowance classification:

- **X class = Tier 1 (8 cities)**
- **Y class = Tier 2 (88 cities in the official annexure)**
- Everything else is Z (Tier 3).

Source: the Ministry of Finance (Department of Expenditure) Office Memorandum 2/5/2014-E.II(B) dated 21 July 2015, whose city annexure is reused by the 7th Pay Commission order dated 7 July 2017.

- [Wikipedia: Classification of Indian cities](https://en.wikipedia.org/wiki/Classification_of_Indian_cities), which cites the official PDF at doe.gov.in.
- [potoolsblog reproduction of the 2017 order with the annexure](https://www.potoolsblog.in/2024/10/classification-of-cities-for.html).

Caveats:

- Wikipedia's table lists 116 Y cities: the 88 below plus 31 others such as Navi Mumbai, Pimpri-Chinchwad, Mohali, Vellore and Kakinada. Those are not in the official annexure, so they are listed separately (section 4) and treated as optional.
- The 2017 order also gives Y-rate status to Shillong, Goa (Panaji), Port Blair, Panchkula and Mohali. Faridabad, Ghaziabad, Noida and Gurugram are paid at Delhi (X) rates.
- Population figures are Census 2011, the last census published. "UA" means the urban agglomeration (the city plus its suburbs). City-only figures come from a secondary summary and should be spot-checked.

## 2. Demand evidence (what we actually know)

| Signal | Result |
|---|---|
| Keyword volumes per city | Pulled 2026-12-08 from the Semrush database (via seotooladda, India, Bulk Keyword Overview) for 98 cities × 3 patterns: "home tuition in {city}", "home tutor in {city}" and "online tuition in {city}". Figures are in the tables below. A blank or "–" means Semrush has no data, which usually means very low volume. |
| Leads (CounsellingRequest.city) | No lead has a city recorded. |
| Students / parents with a city | 1 (Dehradun). |
| Visitors from India by city (first-party analytics) | Ghaziabad 8, Agra 7, Patna 7, Bengaluru 3, Mumbai 3, Samastipur 3, Hyderabad 2, Varanasi 2, Supaul 2, then 1 each: Bhubaneswar, Warangal, Kolkata, Thiruvananthapuram, Sangli, Ahmedabad, Gurugram, Prayagraj, Lucknow, Dehradun, Delhi, Amritsar, Guwahati, Moga, Kalyan. The sample is small, but it is the only first-hand demand signal we have. |

### What the search data shows

1. **Parents search for home tuition, not online tuition, by city.** "online tuition in {city}" has volume in only five cities:
   - Bengaluru 2,900/month
   - Chennai 170
   - Delhi 40
   - Kolkata 20
   - Tiruchirappalli 20

   Every other city is 0 or has no data. "home tuition in {city}" and "home tutor in {city}" carry the demand: Patna has 4,400 each and Lucknow 2,400 and 2,900.
2. **This matters because Remedial One is online only.** City pages can't promise home visits. They can rank for these searches only as an honest "home tutor alternative": a 1-to-1 personal tutor online, with no travel. Expect a lower conversion rate than for "online tuition" searches, and keep the home-versus-online comparison table on every city page.
3. **Demand does not follow population.** Patna, Lucknow, Kanpur, Dehradun, Ranchi, Bhopal and Jabalpur far outrank bigger cities such as Surat (210 / 30), Visakhapatnam, Nashik and Kochi (almost nothing). The ranking below uses the search data, not population.
4. **Difficulty is low:** keyword difficulty (KD) of 8–31 for nearly every city query. Even the current site, which has little authority, can compete.
5. **The biggest single number is already ours to win:** "online tuition in bangalore" at 2,900/month. The existing `/online-tuition/bengaluru` page should target that exact phrase in its title and H1.

After each batch goes live, check Search Console → Performance → Queries, filtered by the city name.

## 3. Master list with build priority

Priority key:

- **Built** = page exists.
- **B1, B2, B3** = proposed build batches.
- **Hold** = no page until there is evidence: Search Console impressions, visitors or leads from that city.

Board names are the state boards a city page should mention next to CBSE and ICSE. Verify each one when writing the page.

### Tier 1 (X): all 8 built

| City | State | Pop. 2011 | State board | Searches/month: home tuition / home tutor / online tuition | Status |
|---|---|---|---|---|---|
| Bengaluru | Karnataka | 8.52M UA | KSEAB | 5400 / 720 / **2900** | Built |
| Delhi | Delhi | 16.35M UA | CBSE dominant | 2900 / 2900 / 40 | Built |
| Chennai | Tamil Nadu | 8.65M UA | TN State Board | 1300 / 1300 / 170 | Built |
| Pune | Maharashtra | 5.06M UA | MSBSHSE | 1300 / 1300 / 0 | Built |
| Hyderabad | Telangana | 7.68M UA | BSE Telangana / TSBIE | 2400 / – / 0 | Built |
| Mumbai | Maharashtra | 18.39M UA | MSBSHSE | 1000 / 1000 / 0 | Built |
| Kolkata | West Bengal | 14.06M UA | WBBSE / WBCHSE | 1000 / 1000 / 20 | Built |
| Ahmedabad | Gujarat | 6.36M UA | GSEB | 320 / 30 / 0 | Built |

### Tier 2 (Y): 88 cities in the official annexure

| City | State | Pop. 2011 | State board | Our visitors | Searches/month: home tuition / home tutor | Priority |
|---|---|---|---|---|---|---|
| Patna | Bihar | 2.05M UA | BSEB | 7 | 4400 / 4400 | **B1** |
| Lucknow | Uttar Pradesh | 2.90M UA | UP Board | 1 | 2400 / 2900 | **B1** |
| Kanpur | Uttar Pradesh | 2.92M UA | UP Board | – | 1600 / 1600 | **B1** |
| Noida | Uttar Pradesh | 0.64M city (NCR) | UP Board (UPMSP) | – | 1300 / 1300 | **B1** |
| Jaipur | Rajasthan | 3.05M UA | RBSE | – | 1300 / 1300 | **B1** |
| Indore | Madhya Pradesh | 2.17M UA | MPBSE | – | 1300 / 1300 | **B1** |
| Chandigarh | Chandigarh | 0.96M city (+ Mohali, Panchkula) | CBSE dominant / PSEB, HBSE nearby | – | 1300 / 1300 | **B1** |
| Dehradun | Uttarakhand | 0.57M city | UBSE | 1 (+1 student) | 1300 / 1300 | **B1** |
| Ranchi | Jharkhand | 1.13M UA | JAC | – | 1300 / 1300 | **B1** |
| Bhopal | Madhya Pradesh | 1.89M UA | MPBSE | – | 210 / 1600 | **B1** |
| Gurugram | Haryana | 0.88M city (NCR) | HBSE | 1 | 590 / 1000 | **B1** |
| Ghaziabad | Uttar Pradesh | 2.38M UA (NCR) | UP Board | 8 | 720 / 720 | **B1** |
| Bhubaneswar | Odisha | 0.84M city | BSE Odisha / CHSE | 1 | 720 / 720 | **B1** |
| Jabalpur | Madhya Pradesh | 1.27M UA | MPBSE | – | 720 / 720 | **B1** |
| Raipur | Chhattisgarh | 1.12M UA | CGBSE | – | 720 / 720 | **B1** |
| Varanasi | Uttar Pradesh | 1.43M UA | UP Board | 2 | 720 / 390 | B2 |
| Ludhiana | Punjab | 1.62M UA | PSEB | – | 480 / 480 | B2 |
| Guwahati | Assam | 0.96M city | ASSEB (formerly SEBA / AHSEC) | 1 | 480 / 480 | B2 |
| Gorakhpur | Uttar Pradesh | 0.67M city | UP Board | – | 720 / 210 | B2 |
| Nagpur | Maharashtra | 2.50M UA | MSBSHSE | – | 390 / 390 | B2 |
| Meerut | Uttar Pradesh | 1.42M UA | UP Board | – | 390 / 390 | B2 |
| Jamshedpur | Jharkhand | 1.34M UA | JAC | – | 390 / 390 | B2 |
| Faridabad | Haryana | 1.41M UA (NCR) | HBSE | – | 320 / 320 | B2 |
| Agra | Uttar Pradesh | 1.76M UA | UP Board | 7 | 320 / 320 | B2 |
| Jodhpur | Rajasthan | 1.14M UA | RBSE | – | 320 / 320 | B2 |
| Coimbatore | Tamil Nadu | 2.14M UA | TN State Board | – | 480 / 110 | B2 |
| Gwalior | Madhya Pradesh | 1.10M UA | MPBSE | – | 320 / 260 | B2 |
| Kota | Rajasthan | 1.00M UA | RBSE | – | 260 / 170 | B3 |
| Thiruvananthapuram | Kerala | 1.68M UA | Kerala State Board | 1 | 390 / – | B3 |
| Vadodara | Gujarat | 1.82M UA | GSEB | – | 170 / 170 | B3 |
| Aligarh | Uttar Pradesh | 0.87M city | UP Board | – | 70 / 260 | B3 |
| Madurai | Tamil Nadu | 1.47M UA | TN State Board | – | 320 / – | B3 |
| Jalandhar | Punjab | 0.86M city | PSEB | – | 40 / 260 | B3 |
| Amritsar | Punjab | 1.18M UA | PSEB | 1 | 140 / 140 | B3 |
| Jammu | Jammu & Kashmir | 0.50M city | JKBOSE | – | 170 / 110 | B3 |
| Tiruchirappalli | Tamil Nadu | 1.02M UA | TN State Board | – | 260 / 0 | B3 |
| Jhansi | Uttar Pradesh | 0.51M city | UP Board | – | 260 / – | B3 |
| Surat | Gujarat | 4.59M UA | GSEB | – | 210 / 30 | B3 |
| Durg-Bhilai | Chhattisgarh | 1.06M UA | CGBSE | – | 20 / 210 | Hold |
| Siliguri | West Bengal | 0.51M city | WBBSE / WBCHSE | – | 110 / 110 | B3 |
| Bareilly | Uttar Pradesh | 0.90M city | UP Board | – | 140 / 20 | Hold |
| Kochi | Kerala | 2.12M UA | Kerala State Board | – | 140 / 0 | Hold |
| Salem | Tamil Nadu | 0.83M city | TN State Board | – | 140 / – | Hold |
| Puducherry | Puducherry | 0.24M city | CBSE (state schools moved from the TN syllabus) | – | 110 / – | Hold |
| Aurangabad (Chh. Sambhajinagar) | Maharashtra | 1.19M UA | MSBSHSE | – | 20 / 30 | Hold |
| Ajmer | Rajasthan | 0.54M city | RBSE | – | 20 / 30 | Hold |
| Thrissur | Kerala | 1.86M UA | Kerala State Board | – | 30 / – | Hold |
| Kannur | Kerala | 1.64M UA | Kerala State Board | – | 30 / – | Hold |
| Amravati | Maharashtra | 0.65M city | MSBSHSE | – | – / 30 | Hold |
| Ujjain | Madhya Pradesh | 0.52M city | MPBSE | – | – / 30 | Hold |
| Jamnagar | Gujarat | 0.48M city | GSEB | – | – / 30 | Hold |
| Kozhikode | Kerala | 2.03M UA | Kerala State Board | – | 20 / – | Hold |
| Srinagar | Jammu & Kashmir | 1.26M UA | JKBOSE | – | 20 / – | Hold |
| Asansol | West Bengal | 1.24M UA | WBBSE / WBCHSE | – | 20 / – | Hold |
| Vasai-Virar | Maharashtra | 1.22M UA | MSBSHSE | – | 20 / 0 | Hold |
| Moradabad | Uttar Pradesh | 0.89M city | UP Board | – | 20 / – | Hold |
| Durgapur | West Bengal | 0.57M city | WBBSE / WBCHSE | – | 20 / – | Hold |
| Bokaro Steel City | Jharkhand | 0.41M city | JAC | – | 10 / 10 | Hold |
| Rajkot | Gujarat | 1.39M UA | GSEB | – | – / 10 | Hold |
| Mysuru | Karnataka | 0.89M city | KSEAB | – | 10 / – | Hold |
| Nanded | Maharashtra | 0.55M city | MSBSHSE | – | 10 / – | Hold |
| Kolhapur | Maharashtra | 0.55M city | MSBSHSE | – | 10 / – | Hold |
| Erode | Tamil Nadu | not found | TN State Board | – | 10 / – | Hold |
| Visakhapatnam | Andhra Pradesh | 1.73M UA | BSEAP | – | – / 0 | Hold |
| Nashik | Maharashtra | 1.56M UA | MSBSHSE | – | – / – | Hold |
| Prayagraj (Allahabad) | Uttar Pradesh | 1.21M UA | UP Board | 1 | – / – | Hold |
| Malappuram | Kerala | 1.70M UA | Kerala State Board | – | – / – | Hold |
| Vijayawada | Andhra Pradesh | 1.48M UA | BSEAP | – | – / – | Hold |
| Dhanbad | Jharkhand | 1.20M UA | JAC | – | – / – | Hold |
| Kollam | Kerala | 1.11M UA | Kerala State Board | – | 0 / – | Hold |
| Solapur | Maharashtra | 0.95M city | MSBSHSE | – | – / – | Hold |
| Hubballi-Dharwad | Karnataka | 0.94M city | KSEAB | – | – / – | Hold |
| Bhiwandi | Maharashtra | 0.71M city | MSBSHSE | – | – / – | Hold |
| Saharanpur | Uttar Pradesh | 0.71M city | UP Board | – | – / – | Hold |
| Guntur | Andhra Pradesh | 0.65M city | BSEAP | – | – / – | Hold |
| Bikaner | Rajasthan | 0.64M city | RBSE | – | – / – | Hold |
| Warangal | Telangana | 0.62M city | BSE Telangana | 1 | – / – | Hold |
| Cuttack | Odisha | 0.61M city | BSE Odisha / CHSE | – | – / – | Hold |
| Firozabad | Uttar Pradesh | 0.60M city | UP Board | – | – / – | Hold |
| Bhavnagar | Gujarat | 0.59M city | GSEB | – | – / – | Hold |
| Kalaburagi (Gulbarga) | Karnataka | 0.53M city | KSEAB | – | 0 / – | Hold |
| Sangli | Maharashtra | 0.50M city | MSBSHSE | 1 | – / – | Hold |
| Nellore | Andhra Pradesh | 0.50M city | BSEAP | – | – / – | Hold |
| Mangaluru | Karnataka | 0.49M city | KSEAB | – | – / – | Hold |
| Belagavi | Karnataka | 0.49M city | KSEAB | – | – / – | Hold |
| Malegaon | Maharashtra | 0.47M city | MSBSHSE | – | – / – | Hold |
| Tiruppur | Tamil Nadu | 0.44M city | TN State Board | – | – / – | Hold |
| Rourkela | Odisha | 0.27M city | BSE Odisha / CHSE | – | 0 / 0 | Hold |

That is 88 Y cities.

## 4. Cities outside the official annexure

These are optional. They appear in Wikipedia's longer Y list or get Y rates under the 2017 order.

- Navi Mumbai (20 / 210 searches), Pimpri-Chinchwad, Dombivli and Kalyan: Mumbai and Pune suburbs. Better covered as areas on the existing Mumbai and Pune pages than as separate pages.
- Mohali and Panchkula: covered by the Chandigarh (tricity) page. Mohali alone has 480 home tuition + 480 home tutor searches a month, so name it in the page title and areas.
- Goa (Panaji), Shillong and Port Blair: Hold.
- Akola, Anand, Bardhaman, Berhampur, Bilaspur, Bellary, Dahod, Dhule, Hamirpur, Jalgaon, Kakinada, Karimnagar, Karnal, Kumbakonam, Kurnool, Mathura, Nadiad, Purulia, Rajamahendravaram, Ratlam, Raichur, Shimla, Thanjavur, Tirunelveli, Tiruvannamalai, Vijayapura and Vellore: Hold.
- Bihar towns Samastipur and Supaul sent visitors but are Tier 3. They belong on the Patna page as "also across Bihar", not as pages of their own.

## 5. Why batches and not all 96 at once

Remedial One teaches online only, so "online tuition in {city}" pages are the kind of near-duplicate location pages Google's doorway-page policy targets. That policy can pull down the whole site, not just those pages. The 8 existing city pages work because each has real local content: zone-wise areas, the local board, and home-tutor versus online context.

The rules, matching the quality gate already in `lib/seo`:

1. Each page needs its own researched facts (section 6). There is no copy-paste with the name swapped.
2. Build a batch, then wait 4–6 weeks. In Search Console, check that the pages are indexed and getting impressions before the next batch.
3. A "Hold" city moves up only on evidence: Search Console impressions for the city, visitors, or a lead from there.
4. Follow the same content rules as everywhere else: no invented addresses, offices, student counts, ratings or results, and no "free demo" (demos are paid).

## 6. Research to do per city before its page is written

- **Areas:** 4–6 zones with real neighbourhoods. Use well-known residential and school areas (sector numbers for Noida, Gurugram and Chandigarh).
- **Boards:** state board name, exam months, and how common CBSE and ICSE schools are there. Also the medium-of-instruction context, e.g. Hindi-medium UP Board students moving to English-medium CBSE in Class 9.
- **Local exam context:**
  - Kota: JEE/NEET coaching culture; position as school-subject support, not coaching.
  - Kerala cities: the Kerala SSLC/Plus Two pattern.
  - Tamil Nadu: the State Board versus Samacheer syllabus.
- **Why online fits that city:** commute and traffic (NCR, Bengaluru), shortage of subject tutors in smaller cities, and parents working in Gulf or other countries (Kerala).
- **Search results check** (one Semrush keyword lookup per city): look at the top 5 results for "online tuition in {city}" and "home tutor in {city}", and note what parents are offered (home tutor platforms, coaching centres) so the page answers the gap.
- **More patterns per city** in the same bulk lookup: "tuition classes in {city}", "{subject} tutor in {city}", "class 10 tuition in {city}". Use them as section headings and FAQs where they have volume.

## 7. Proposed next step

Research and write **Batch 1**. These are the 15 Tier-2 cities with the most searches; the combined home tuition + home tutor searches per month are in brackets.

- Patna (8,800)
- Lucknow (5,300)
- Kanpur (3,200)
- 2,600 each: Noida, Jaipur, Indore, Chandigarh tricity (+ Mohali 960), Dehradun, Ranchi
- Bhopal (1,810)
- Gurugram (1,590)
- 1,440 each: Ghaziabad, Bhubaneswar, Jabalpur, Raipur (+ Bhilai 230)

Together that is about 40,000 searches a month.

**Same batch, no new page:** retitle `/online-tuition/bengaluru` for "online tuition in Bangalore" (2,900/month). Use "Bangalore" as well as "Bengaluru", because that is what people type.

**Batch 2** (12), 4–6 weeks later:

- Varanasi, Ludhiana, Guwahati, Gorakhpur, Nagpur, Meerut
- Jamshedpur, Faridabad, Agra, Jodhpur, Coimbatore, Gwalior

**Batch 3** (12): Kota, Thiruvananthapuram, Vadodara, Aligarh, Madurai, Jalandhar, Amritsar, Jammu, Tiruchirappalli, Jhansi, Surat, Siliguri.

**Hold:** everything else. Under 200 searches a month, or no data.

## 8. Status

- **2026-12-08: Batch 1 built locally (not deployed).** 15 pages at `/online-tuition/{patna, lucknow, kanpur, noida, jaipur, indore, chandigarh, dehradun, ranchi, bhopal, gurugram, ghaziabad, bhubaneswar, jabalpur, raipur}`. Each has its own state-board facts with official sources (`lib/content/depth/cities.ts`), neighbourhoods and Class 9/11 notes. The titles lead with "Home Tuition in {city}, Online 1-to-1", and the pages say plainly that there are no home visits.
- `/online-tuition/bengaluru` is retitled "Online Tuition Classes in Bangalore (Bengaluru)".
- **Next:** deploy, submit the sitemap, and request indexing for Patna, Lucknow and Kanpur first. Batch 2 starts once Search Console shows Batch 1 impressions, 4–6 weeks after deploy.
