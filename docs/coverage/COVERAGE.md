# Data coverage report

Generated 2026-12-13T11:07:30.239Z for application cycle **2026-2027**. Produced by `npm run data:coverage`.

**Value coverage** is the share of schools with a verified value. **Resolved coverage** adds schools where the absence of a value is itself verified and explained (not applicable, not published, rolling admission). A missing value and a value that does not exist are different things, and only the first is a gap.

```
PreLaw Advisor data coverage — 2026-12-13 (cycle 2026-2027)
Active schools: 198 (aba_approved: 194, aba_teach_out: 1, aba_provisional: 3)
Latest verified years: 509 2025, employment 2025, bar 2026, tuition 2025-2026
                                                           value  resolved
ABA quantitative data
  School basics (name, city, state, website)               100.0%  100.0%
  Current ABA accreditation status                         100.0%  100.0%
  Current Standard 509 admissions statistics                99.0%  100.0%
  Historical 509 (≥ 2 report years)                         99.0%  100.0%
  Latest employment outcomes                                98.5%  100.0%
  Latest bar-passage outcomes                               98.5%  100.0%
  Current tuition / cost data                               99.0%  100.0%
  Current J.D. enrollment by race, ethnicity and gender     99.0%  100.0%
  Identity + latest facts traceable to verified sources     99.0%  100.0%
Admissions cycle
  Current-cycle admissions requirements                     97.5%   98.0%
  Current-cycle application deadline                        81.3%   96.5%
  Current-cycle testing policy                              97.0%   97.5%
  Current-cycle essays and statements                       92.9%   93.4%
  Current-cycle recommendation letters                      87.4%   87.9%
Programs
  J.D. formats (ABA lists)                                  99.0%   99.0%
  Program offerings (school site)                           88.9%   88.9%
Taxonomy
  Area-of-law mapping                                       83.8%   88.9%
Programs: 2991 verified. Areas of law: 86 (41 subareas), 1564 verified school-program links at 166 schools. Majors: CIP 2020, 2648 codes.
Unresolved school/dimension pairs: 99
NOT complete: at least one dimension is resolved for fewer than 99% of schools.
```

## ABA quantitative data

| Dimension | Value coverage | Resolved coverage | States |
|---|--:|--:|---|
| School basics (name, city, state, website) | 100.0% | 100.0% | verified_present 198 |
| Current ABA accreditation status | 100.0% | 100.0% | verified_present 198 |
| Current Standard 509 admissions statistics | 99.0% | 100.0% | verified_present 196, verified_not_applicable 2 |
| Historical 509 (≥ 2 report years) | 99.0% | 100.0% | verified_present 196, verified_not_applicable 2 |
| Latest employment outcomes | 98.5% | 100.0% | verified_present 195, verified_not_applicable 3 |
| Latest bar-passage outcomes | 98.5% | 100.0% | verified_present 195, verified_not_applicable 3 |
| Current tuition / cost data | 99.0% | 100.0% | verified_present 196, verified_not_applicable 2 |
| Current J.D. enrollment by race, ethnicity and gender | 99.0% | 100.0% | verified_present 196, verified_not_applicable 2 |
| Identity + latest facts traceable to verified sources | 99.0% | 100.0% | verified_present 196, verified_not_applicable 2 |

## Admissions cycle

| Dimension | Value coverage | Resolved coverage | States |
|---|--:|--:|---|
| Current-cycle admissions requirements | 97.5% | 98.0% | verified_present 193, parse_failed 3, verified_not_applicable 1, retrieval_blocked 1 |
| Current-cycle application deadline | 81.3% | 96.5% | verified_present 161, verified_rolling_no_fixed_deadline 27, parse_failed 4, retrieval_blocked 3, verified_not_published 2, verified_not_applicable 1 |
| Current-cycle testing policy | 97.0% | 97.5% | verified_present 192, parse_failed 4, verified_not_applicable 1, retrieval_blocked 1 |
| Current-cycle essays and statements | 92.9% | 93.4% | verified_present 184, parse_failed 9, retrieval_blocked 4, verified_not_applicable 1 |
| Current-cycle recommendation letters | 87.4% | 87.9% | verified_present 173, parse_failed 19, retrieval_blocked 5, verified_not_applicable 1 |

## Programs

| Dimension | Value coverage | Resolved coverage | States |
|---|--:|--:|---|
| J.D. formats (ABA lists) | 99.0% | 99.0% | verified_present 196, unresolved 2 |
| Program offerings (school site) | 88.9% | 88.9% | verified_present 176, retrieval_blocked 17, parse_failed 5 |

## Taxonomy

| Dimension | Value coverage | Resolved coverage | States |
|---|--:|--:|---|
| Area-of-law mapping | 83.8% | 88.9% | verified_present 166, retrieval_blocked 17, verified_not_published 10, parse_failed 5 |

## Program types

Verified programs read from schools' own sites. A school with none of a type may still offer it.

| Program type | Schools | Programs |
|---|--:|--:|
| clinic | 158 | 1022 |
| center_institute | 126 | 552 |
| llm | 108 | 232 |
| journal | 89 | 235 |
| joint_degree | 77 | 269 |
| certificate | 62 | 182 |
| masters_legal_studies | 60 | 98 |
| externship | 52 | 154 |
| moot_court | 36 | 47 |
| study_abroad | 34 | 47 |
| concentration | 32 | 110 |
| sjd_jsd | 30 | 33 |
| jd_accelerated | 8 | 10 |

## Taxonomies

| Item | Count |
|---|--:|
| Areas of law | 86 |
| of which subareas | 41 |
| Area aliases | 276 |
| Verified program ↔ area links | 1564 |
| Schools with at least one verified link | 166 |
| CIP 2020 codes | 2648 |
| of which six-digit programs | 2143 |

## Unresolved

99 school/dimension pairs have neither a verified value nor a verified explanation.

| School | Dimension | State | Reason |
|---|---|---|---|
| American University Washington College of Law | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| American University Washington College of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| American University Washington College of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| Baylor Law School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Baylor Law School | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| Drexel University Thomas R. Kline School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Drexel University Thomas R. Kline School of Law | Program offerings | Could not be read | 14 official page(s) were retrieved but no program names could be read from them. |
| Drexel University Thomas R. Kline School of Law | Area-of-law mapping | Could not be read | No verified programs to link to areas of law. 14 official page(s) were retrieved but no program names could be read from them. |
| Faulkner University, Thomas Goode Jones School of Law | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| Faulkner University, Thomas Goode Jones School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Faulkner University, Thomas Goode Jones School of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| Golden Gate University School of Law | J.D. formats | Unresolved | Not yet matched to the ABA part-time and distance-education lists. |
| Golden Gate University School of Law | Program offerings | Could not be read | 1 official page(s) were retrieved but no program names could be read from them. |
| Golden Gate University School of Law | Area-of-law mapping | Could not be read | No verified programs to link to areas of law. 1 official page(s) were retrieved but no program names could be read from them. |
| Gonzaga University School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Gonzaga University School of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| High Point University Kenneth F. Kahn School of Law | J.D. formats | Unresolved | Not yet matched to the ABA part-time and distance-education lists. |
| Inter American University of Puerto Rico - Law School | admissions requirements | Retrieval blocked | The school's site refused automated retrieval. |
| Inter American University of Puerto Rico - Law School | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| Inter American University of Puerto Rico - Law School | testing policy | Retrieval blocked | The school's site refused automated retrieval. |
| Inter American University of Puerto Rico - Law School | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Inter American University of Puerto Rico - Law School | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| J. Reuben Clark Law School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| J. Reuben Clark Law School | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (robots_disallowed). |
| Jacksonville University College of Law | Program offerings | Could not be read | Official pages were retrieved, but none of the names read from them was a specific program. |
| Jacksonville University College of Law | Area-of-law mapping | Could not be read | No verified programs to link to areas of law. Official pages were retrieved, but none of the names read from them was a specific program. |
| Lincoln Memorial University Duncan School of Law | Program offerings | Could not be read | Official pages were retrieved, but none of the names read from them was a specific program. |
| Lincoln Memorial University Duncan School of Law | Area-of-law mapping | Could not be read | No verified programs to link to areas of law. Official pages were retrieved, but none of the names read from them was a specific program. |
| Michigan State University College of Law | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Mississippi College School of Law | admissions requirements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Mitchell Hamline School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| North Carolina Central University School of Law | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| North Carolina Central University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| North Carolina Central University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Northern Illinois University College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Northern Kentucky University Salmon P. Chase College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Northwestern University Pritzker School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Oklahoma City University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Oklahoma City University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Penn State Dickinson Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Pontifical Catholic University of Puerto Rico | essays and statements | Retrieval blocked | The school's site could not be reached. |
| Pontifical Catholic University of Puerto Rico | recommendation letters | Retrieval blocked | The school's site could not be reached. |
| Regent University School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Regent University School of Law | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Regent University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Regent University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Sandra Day O'Connor College of Law at Arizona State University | admissions requirements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Southern University Law Center | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Southern University Law Center | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| Southern University Law Center | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Southern University Law Center | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| St. John's University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St. Thomas University College of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St. Thomas University College of Law | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St. Thomas University College of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St. Thomas University College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Stetson University College of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Stetson University College of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| Texas A&M University School of Law | recommendation letters | Retrieval blocked | The school's site could not be reached. |
| Texas A&M University School of Law | Program offerings | Retrieval blocked | The school's site could not be reached (http_error: HTTP 404 Not Found). |
| Texas A&M University School of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site could not be reached (http_error: HTTP 404 Not Found). |
| Texas Tech University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Texas Tech University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Touro University Jacob D. Fuchsberg Law Center | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Tulane University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University at Buffalo School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of California, Davis School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of California, Davis School of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| University of Georgia School of Law | admissions requirements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Georgia School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Georgia School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Illinois College of Law at Urbana-Champaign | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Kansas School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| University of Kansas School of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (robots_disallowed). |
| University of Michigan Law School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of Michigan Law School | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| University of Missouri - Kansas City School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of North Carolina School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of North Carolina School of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| University of Pennsylvania Carey Law School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of Pennsylvania Carey Law School | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| University of Puerto Rico | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Puerto Rico | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of San Diego, School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of South Dakota | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| University of South Dakota | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (robots_disallowed). |
| University of Tennessee Winston College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Virginia School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of Virginia School of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| University of Wyoming College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of the District of Columbia David A. Clarke School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Vermont Law and Graduate School | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Vermont Law and Graduate School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Vermont Law and Graduate School | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| West Virginia University College of Law | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| West Virginia University College of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| West Virginia University College of Law | Area-of-law mapping | Retrieval blocked | No verified programs to link to areas of law. The school's site refused automated retrieval (http_error 403). |
| Wilmington University School of Law | Program offerings | Could not be read | 5 official page(s) were retrieved but no program names could be read from them. |
| Wilmington University School of Law | Area-of-law mapping | Could not be read | No verified programs to link to areas of law. 5 official page(s) were retrieved but no program names could be read from them. |

## Per school

Key: ✓ verified · NP not published by the school · NA not applicable · R rolling admission, no fixed deadline · NS no official source exists · B retrieval blocked · P awaiting review · F could not be read · S out of date · — unresolved

| School | State | School basics | ABA accreditation status | Standard 509 admissions statistics | Historical 509 | Latest employment outcomes | Latest bar-passage outcomes | tuition / cost data | J.D. enrollment by race, ethnicity and gender | Identity + latest facts traceable to verified sources | admissions requirements | application deadline | testing policy | essays and statements | recommendation letters | J.D. formats | Program offerings | Area-of-law mapping |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Albany Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Alexander Blewett III School of Law at the University of Montana | MT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| American University Washington College of Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | B | ✓ | B | B |
| Appalachian School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Atlanta's John Marshall Law School | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Ave Maria School of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Barry University School of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Baylor Law School | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| Belmont University College of Law | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Benjamin N. Cardozo School of Law, Yeshiva University | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Boston College Law School | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | NP |
| Boston University School of Law | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Brooklyn Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| California Western School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Campbell University School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Capital University Law School | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Case Western Reserve University School of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cecil C. Humphreys School of Law | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Chapman University Dale E. Fowler School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Charleston School of Law | SC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Chicago-Kent College of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| City University of New York School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cleveland State University College of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| College of Law - University of Cincinnati | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Columbia Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Columbus School of Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cornell Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Creighton School of Law | NE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| DePaul University College of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Drake University Law School | IA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Drexel University Thomas R. Kline School of Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | F | F |
| Duke Law School | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Elon University School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Emory University School of Law | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Faulkner University, Thomas Goode Jones School of Law | AL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | ✓ | ✓ | ✓ | ✓ | B | B |
| Florida A&M University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Florida International University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | NP |
| Florida State University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Fordham University School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| George Mason University, Antonin Scalia Law School | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Georgetown Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Georgia State University College of Law | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Golden Gate University School of Law | CA | ✓ | ✓ | NA | ✓ | NA | NA | NA | NA | NA | NA | NA | NA | NA | NA | — | F | F |
| Gonzaga University School of Law | WA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| Harvard Law School | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| High Point University Kenneth F. Kahn School of Law | NC | ✓ | ✓ | NA | NA | NA | NA | NA | NA | NA | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | NP |
| Howard University School of Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Indiana University Maurer School of Law | IN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Inter American University of Puerto Rico - Law School | PR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | B | B | B | ✓ | ✓ | NP |
| J. Reuben Clark Law School | UT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | B | B |
| Jacksonville University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F |
| LMU Loyola Law School | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| LSU Paul M. Hebert Law Center | LA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Levin College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Lewis & Clark Law School | OR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Liberty School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Lincoln Memorial University Duncan School of Law | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F |
| Louis D. Brandeis School of Law | KY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Loyola University Chicago School of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Loyola University New Orleans College of Law | LA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Marquette University Law School | WI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Maurice A. Deane School of Law at Hofstra University | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| McGeorge School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Mercer University School of Law | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Michigan State University College of Law | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | F | ✓ | ✓ | ✓ | ✓ | ✓ |
| Mississippi College School of Law | MS | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Mitchell Hamline School of Law | MN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Moritz College of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| NYU School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| New England Law | Boston | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| New York Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| North Carolina Central University School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | F | F | F | ✓ | ✓ | ✓ |
| Northeastern University School of Law | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Northern Illinois University College of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Northern Kentucky University Salmon P. Chase College of Law | KY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | NP |
| Northwestern University Pritzker School of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Notre Dame Law School | IN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Nova Southeastern University Shepard Broad College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Ohio Northern University, Pettit College of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | NP |
| Oklahoma City University School of Law | OK | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | F | F | ✓ | ✓ | ✓ |
| Pace University - Elisabeth Haub School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Penn State Dickinson Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Pontifical Catholic University of Puerto Rico | PR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | ✓ | ✓ | NP |
| Quinnipiac University School of Law | CT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Regent University School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | F | F | ✓ | ✓ | ✓ |
| Rick J. Caruso School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Robert H. McKinney School of Law | IN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Roger Williams University School of Law | RI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Rutgers Law School | NJ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| SMU Dedman School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Saint Louis University School of Law | MO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Samford University Cumberland School of Law | AL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Sandra Day O'Connor College of Law at Arizona State University | AZ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Santa Clara University Law School | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Seattle University School of Law | WA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Seton Hall University School of Law | NJ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| South Texas College of Law Houston | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Southern Illinois University Simmons Law School | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | NP |
| Southern University Law Center | LA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | ✓ | B | B |
| Southwestern Law School | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| St Thomas School of Law, University of (Minneapolis) | MN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| St. John's University School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| St. Mary's University School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| St. Thomas University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | F | F | ✓ | ✓ | ✓ |
| Stanford Law School | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Stetson University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| Suffolk University Law School | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Syracuse University College of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Temple University James E. Beasley School of Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Texas A&M University School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | ✓ | B | B |
| Texas Tech University School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | ✓ | ✓ | ✓ |
| The George Washington University Law School | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Akron School of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Alabama School of Law | AL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Chicago Law School | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Iowa College of Law | IA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Toledo College of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Tulsa College of Law | OK | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thomas M. Cooley Law School | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thomas R. Kline School of Law of Duquesne University | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thurgood Marshall School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Touro University Jacob D. Fuchsberg Law Center | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | F | ✓ | ✓ | ✓ | ✓ |
| Tulane University School of Law | LA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ |
| UALR William H. Bowen School of Law | AR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| UCLA School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University at Buffalo School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of Arizona James E. Rogers College of Law | AZ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Arkansas School of Law | AR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Baltimore School of Law | MD | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of California – San Francisco | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of California, Berkeley School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of California, Davis School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| University of California, Irvine School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Colorado Law School | CO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Connecticut School of Law | CT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Dayton School of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Denver Sturm College of Law | CO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Detroit Mercy School of Law | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | NP |
| University of Georgia School of Law | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | F | F | ✓ | ✓ | ✓ |
| University of Houston Law Center | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Idaho College of Law | ID | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Illinois Chicago School of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Illinois College of Law at Urbana-Champaign | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Kansas School of Law | KS | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| University of Kentucky J. David Rosenberg College of Law | KY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Maine School of Law | ME | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Maryland Francis King Carey School of Law | MD | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Massachusetts School of Law-Dartmouth | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Miami School of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Michigan Law School | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| University of Minnesota Law School | MN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Mississippi School of Law | MS | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Missouri - Kansas City School of Law | MO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of Missouri School of Law | MO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Nebraska College of Law | NE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of New Hampshire Franklin Pierce School of Law | NH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of New Mexico School of Law | NM | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of North Carolina School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| University of North Dakota School of Law | ND | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of North Texas Dallas College of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Oklahoma College of Law | OK | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Oregon School of Law | OR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Pennsylvania Carey Law School | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| University of Pittsburgh School of Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Puerto Rico | PR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | ✓ | ✓ | NP |
| University of Richmond School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of San Diego, School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of San Francisco School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of South Carolina Joseph F. Rice School of Law | SC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of South Dakota | SD | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| University of Southern California Gould School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Tennessee Winston College of Law | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of Texas School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Utah S.J. Quinney College of Law | UT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Virginia School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B |
| University of Washington School of Law | WA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Wisconsin Law School | WI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Wyoming College of Law | WY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of the District of Columbia David A. Clarke School of Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Vanderbilt University Law School | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Vermont Law and Graduate School | VT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | B | ✓ | ✓ | B | B |
| Villanova University Charles Widger School of Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Wake Forest University School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Washburn University School of Law | KS | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Washington University School of Law (WashU Law) | MO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Washington and Lee University School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Wayne State University Law School | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| West Virginia University College of Law | WV | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | ✓ | ✓ | ✓ | ✓ | B | B |
| Western New England University School of Law | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Western State College of Law at Westcliff University | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Widener University Commonwealth Law School | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Widener University Delaware Law School | DE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | NP | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Willamette University School of Law | OR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| William & Mary Law School | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| William S. Boyd School of Law, University of Nevada Las Vegas | NV | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| William S. Richardson School of Law | HI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Wilmington University School of Law | DE | ✓ | ✓ | ✓ | NA | NA | NA | ✓ | ✓ | ✓ | ✓ | NP | ✓ | ✓ | ✓ | ✓ | F | F |
| Yale Law School | CT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
