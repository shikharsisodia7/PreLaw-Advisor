# Data coverage report

Generated 2026-09-29T06:38:34.655Z for application cycle **2026-2027**. Produced by `npm run data:coverage`.

**Value coverage** is the share of schools with a verified value. **Resolved coverage** adds schools where the absence of a value is itself verified and explained (not applicable, not published, rolling admission). A missing value and a value that does not exist are different things, and only the first is a gap.

```
PreLaw Advisor data coverage — 2026-09-29 (cycle 2026-2027)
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
  Identity + latest facts traceable to verified sources     99.0%  100.0%
Admissions cycle
  Current-cycle admissions requirements                     92.4%   92.9%
  Current-cycle application deadline                        52.5%   85.9%
  Current-cycle testing policy                              92.9%   93.4%
  Current-cycle essays and statements                       87.9%   88.4%
  Current-cycle recommendation letters                      82.3%   82.8%
Programs
  J.D. formats (ABA lists)                                  99.0%   99.0%
  Program offerings (school site)                           81.8%   81.8%
Taxonomy
  Area-of-law mapping                                       77.8%   81.8%
Programs: 2839 verified. Areas of law: 85 (40 subareas), 1490 verified school-program links at 154 schools. Majors: CIP 2020, 2648 codes.
Unresolved school/dimension pairs: 186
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
| Identity + latest facts traceable to verified sources | 99.0% | 100.0% | verified_present 196, verified_not_applicable 2 |

## Admissions cycle

| Dimension | Value coverage | Resolved coverage | States |
|---|--:|--:|---|
| Current-cycle admissions requirements | 92.4% | 92.9% | verified_present 183, retrieval_blocked 8, parse_failed 6, verified_not_applicable 1 |
| Current-cycle application deadline | 52.5% | 85.9% | verified_present 104, verified_rolling_no_fixed_deadline 65, parse_failed 19, retrieval_blocked 9, verified_not_applicable 1 |
| Current-cycle testing policy | 92.9% | 93.4% | verified_present 184, retrieval_blocked 7, parse_failed 6, verified_not_applicable 1 |
| Current-cycle essays and statements | 87.9% | 88.4% | verified_present 174, parse_failed 13, retrieval_blocked 10, verified_not_applicable 1 |
| Current-cycle recommendation letters | 82.3% | 82.8% | verified_present 163, parse_failed 23, retrieval_blocked 11, verified_not_applicable 1 |

## Programs

| Dimension | Value coverage | Resolved coverage | States |
|---|--:|--:|---|
| J.D. formats (ABA lists) | 99.0% | 99.0% | verified_present 196, unresolved 2 |
| Program offerings (school site) | 81.8% | 81.8% | verified_present 162, retrieval_blocked 26, parse_failed 10 |

## Taxonomy

| Dimension | Value coverage | Resolved coverage | States |
|---|--:|--:|---|
| Area-of-law mapping | 77.8% | 81.8% | verified_present 154, unresolved 36, verified_not_published 8 |

## Program types

Verified programs read from schools' own sites. A school with none of a type may still offer it.

| Program type | Schools | Programs |
|---|--:|--:|
| clinic | 145 | 958 |
| center_institute | 117 | 530 |
| llm | 101 | 222 |
| journal | 81 | 219 |
| joint_degree | 72 | 261 |
| certificate | 60 | 178 |
| masters_legal_studies | 57 | 94 |
| externship | 48 | 137 |
| moot_court | 34 | 45 |
| study_abroad | 31 | 44 |
| concentration | 31 | 109 |
| sjd_jsd | 29 | 32 |
| jd_accelerated | 8 | 10 |

## Taxonomies

| Item | Count |
|---|--:|
| Areas of law | 85 |
| of which subareas | 40 |
| Area aliases | 262 |
| Verified program ↔ area links | 1490 |
| Schools with at least one verified link | 154 |
| CIP 2020 codes | 2648 |
| of which six-digit programs | 2143 |

## Unresolved

186 school/dimension pairs have neither a verified value nor a verified explanation.

| School | Dimension | State | Reason |
|---|---|---|---|
| American University Washington College of Law | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| American University Washington College of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| American University Washington College of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Ave Maria School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Baylor Law School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Baylor Law School | Area-of-law mapping | Unresolved | Not yet checked. |
| Campbell University School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Charleston School of Law | admissions requirements | Retrieval blocked | The school's site refused automated retrieval. |
| Charleston School of Law | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| Charleston School of Law | testing policy | Retrieval blocked | The school's site refused automated retrieval. |
| Charleston School of Law | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Charleston School of Law | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| Charleston School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| Charleston School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Creighton School of Law | admissions requirements | Retrieval blocked | The school's site refused automated retrieval. |
| Creighton School of Law | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| Creighton School of Law | testing policy | Retrieval blocked | The school's site refused automated retrieval. |
| Creighton School of Law | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Creighton School of Law | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| Creighton School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| Creighton School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Drexel University Thomas R. Kline School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Drexel University Thomas R. Kline School of Law | Program offerings | Could not be read | 14 official page(s) were retrieved but no program names could be read from them. |
| Drexel University Thomas R. Kline School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Faulkner University, Thomas Goode Jones School of Law | admissions requirements | Retrieval blocked | The school's site refused automated retrieval. |
| Faulkner University, Thomas Goode Jones School of Law | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| Faulkner University, Thomas Goode Jones School of Law | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Faulkner University, Thomas Goode Jones School of Law | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| Faulkner University, Thomas Goode Jones School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Faulkner University, Thomas Goode Jones School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Florida State University College of Law | admissions requirements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Florida State University College of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Florida State University College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Golden Gate University School of Law | J.D. formats | Unresolved | Not yet matched to the ABA part-time and distance-education lists. |
| Golden Gate University School of Law | Program offerings | Could not be read | 1 official page(s) were retrieved but no program names could be read from them. |
| Golden Gate University School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Gonzaga University School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Gonzaga University School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| High Point University Kenneth F. Kahn School of Law | J.D. formats | Unresolved | Not yet matched to the ABA part-time and distance-education lists. |
| Inter American University of Puerto Rico - Law School | admissions requirements | Retrieval blocked | The school's site refused automated retrieval. |
| Inter American University of Puerto Rico - Law School | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| Inter American University of Puerto Rico - Law School | testing policy | Retrieval blocked | The school's site refused automated retrieval. |
| Inter American University of Puerto Rico - Law School | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Inter American University of Puerto Rico - Law School | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| Inter American University of Puerto Rico - Law School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| Inter American University of Puerto Rico - Law School | Area-of-law mapping | Unresolved | Not yet checked. |
| J. Reuben Clark Law School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| J. Reuben Clark Law School | Area-of-law mapping | Unresolved | Not yet checked. |
| Jacksonville University College of Law | Program offerings | Could not be read | Official pages were retrieved, but none of the names read from them was a specific program. |
| Jacksonville University College of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Levin College of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| Levin College of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Lincoln Memorial University Duncan School of Law | Program offerings | Could not be read | Official pages were retrieved, but none of the names read from them was a specific program. |
| Lincoln Memorial University Duncan School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Mercer University School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| Mercer University School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Michigan State University College of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Michigan State University College of Law | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Mississippi College School of Law | admissions requirements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Mississippi College School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Mitchell Hamline School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| North Carolina Central University School of Law | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| North Carolina Central University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| North Carolina Central University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Northern Illinois University College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Northern Kentucky University Salmon P. Chase College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Northwestern University Pritzker School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Northwestern University Pritzker School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Ohio Northern University, Pettit College of Law | Program offerings | Could not be read | Official pages were retrieved, but none of the names read from them was a specific program. |
| Ohio Northern University, Pettit College of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Oklahoma City University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Oklahoma City University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Penn State Dickinson Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Pontifical Catholic University of Puerto Rico | admissions requirements | Retrieval blocked | The school's site could not be reached. |
| Pontifical Catholic University of Puerto Rico | application deadline | Retrieval blocked | The school's site could not be reached. |
| Pontifical Catholic University of Puerto Rico | testing policy | Retrieval blocked | The school's site could not be reached. |
| Pontifical Catholic University of Puerto Rico | essays and statements | Retrieval blocked | The school's site could not be reached. |
| Pontifical Catholic University of Puerto Rico | recommendation letters | Retrieval blocked | The school's site could not be reached. |
| Regent University School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Regent University School of Law | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Regent University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Regent University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| SMU Dedman School of Law | Program offerings | Retrieval blocked | The school's site could not be reached (http_error: HTTP 404 Not Found). |
| SMU Dedman School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Sandra Day O'Connor College of Law at Arizona State University | admissions requirements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Sandra Day O'Connor College of Law at Arizona State University | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Sandra Day O'Connor College of Law at Arizona State University | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| South Texas College of Law Houston | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| South Texas College of Law Houston | Area-of-law mapping | Unresolved | Not yet checked. |
| Southern University Law Center | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Southern University Law Center | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| Southern University Law Center | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Southern University Law Center | Area-of-law mapping | Unresolved | Not yet checked. |
| St Thomas School of Law, University of (Minneapolis) | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St Thomas School of Law, University of (Minneapolis) | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St. John's University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St. Thomas University College of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St. Thomas University College of Law | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St. Thomas University College of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| St. Thomas University College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Stetson University College of Law | admissions requirements | Retrieval blocked | The school's site refused automated retrieval. |
| Stetson University College of Law | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| Stetson University College of Law | testing policy | Retrieval blocked | The school's site refused automated retrieval. |
| Stetson University College of Law | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Stetson University College of Law | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| Stetson University College of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Stetson University College of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Texas A&M University School of Law | recommendation letters | Retrieval blocked | The school's site could not be reached. |
| Texas A&M University School of Law | Program offerings | Retrieval blocked | The school's site could not be reached (http_error: HTTP 404 Not Found). |
| Texas A&M University School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Texas Tech University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Texas Tech University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| The University of Akron School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Thurgood Marshall School of Law | admissions requirements | Retrieval blocked | The school's site could not be reached. |
| Thurgood Marshall School of Law | application deadline | Retrieval blocked | The school's site could not be reached. |
| Thurgood Marshall School of Law | testing policy | Retrieval blocked | The school's site could not be reached. |
| Thurgood Marshall School of Law | essays and statements | Retrieval blocked | The school's site could not be reached. |
| Thurgood Marshall School of Law | recommendation letters | Retrieval blocked | The school's site could not be reached. |
| Thurgood Marshall School of Law | Program offerings | Retrieval blocked | The school's site could not be reached (http_error: HTTP 404 Not Found). |
| Thurgood Marshall School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Touro University Jacob D. Fuchsberg Law Center | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Tulane University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University at Buffalo School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of California, Davis School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of California, Davis School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| University of Detroit Mercy School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Georgia School of Law | admissions requirements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Georgia School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Georgia School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Georgia School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Illinois College of Law at Urbana-Champaign | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Kansas School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| University of Kansas School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| University of Kentucky J. David Rosenberg College of Law | Program offerings | Could not be read | 1 official page(s) were retrieved but no program names could be read from them. |
| University of Kentucky J. David Rosenberg College of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| University of Michigan Law School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of Michigan Law School | Area-of-law mapping | Unresolved | Not yet checked. |
| University of Mississippi School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Missouri - Kansas City School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of North Carolina School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of North Carolina School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| University of Oklahoma College of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Pennsylvania Carey Law School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of Pennsylvania Carey Law School | Area-of-law mapping | Unresolved | Not yet checked. |
| University of Puerto Rico | admissions requirements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Puerto Rico | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Puerto Rico | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Puerto Rico | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Puerto Rico | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of San Diego, School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of South Dakota | admissions requirements | Retrieval blocked | The school's site refused automated retrieval. |
| University of South Dakota | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| University of South Dakota | testing policy | Retrieval blocked | The school's site refused automated retrieval. |
| University of South Dakota | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| University of South Dakota | recommendation letters | Retrieval blocked | The school's site refused automated retrieval. |
| University of South Dakota | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| University of South Dakota | Area-of-law mapping | Unresolved | Not yet checked. |
| University of Tennessee Winston College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of Virginia School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| University of Virginia School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| University of Wyoming College of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| University of the District of Columbia David A. Clarke School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Vermont Law and Graduate School | essays and statements | Retrieval blocked | The school's site refused automated retrieval. |
| Vermont Law and Graduate School | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| Vermont Law and Graduate School | Area-of-law mapping | Unresolved | Not yet checked. |
| Villanova University Charles Widger School of Law | Program offerings | Could not be read | 1 official page(s) were retrieved but no program names could be read from them. |
| Villanova University Charles Widger School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Washington and Lee University School of Law | admissions requirements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Washington and Lee University School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Washington and Lee University School of Law | testing policy | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Washington and Lee University School of Law | essays and statements | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Washington and Lee University School of Law | recommendation letters | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Washington and Lee University School of Law | Program offerings | Could not be read | 2 official page(s) were retrieved but no program names could be read from them. |
| Washington and Lee University School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Wayne State University Law School | Program offerings | Could not be read | 2 official page(s) were retrieved but no program names could be read from them. |
| Wayne State University Law School | Area-of-law mapping | Unresolved | Not yet checked. |
| West Virginia University College of Law | application deadline | Retrieval blocked | The school's site refused automated retrieval. |
| West Virginia University College of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (http_error 403). |
| West Virginia University College of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Widener University Delaware Law School | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Willamette University School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| William S. Richardson School of Law | Program offerings | Retrieval blocked | The school's site refused automated retrieval (robots_disallowed). |
| William S. Richardson School of Law | Area-of-law mapping | Unresolved | Not yet checked. |
| Wilmington University School of Law | application deadline | Could not be read | Official admissions pages were retrieved, but this item could not be read from them. |
| Wilmington University School of Law | Program offerings | Could not be read | 5 official page(s) were retrieved but no program names could be read from them. |
| Wilmington University School of Law | Area-of-law mapping | Unresolved | Not yet checked. |

## Per school

Key: ✓ verified · NP not published by the school · NA not applicable · R rolling admission, no fixed deadline · NS no official source exists · B retrieval blocked · P awaiting review · F could not be read · S out of date · — unresolved

| School | State | School basics | ABA accreditation status | Standard 509 admissions statistics | Historical 509 | Latest employment outcomes | Latest bar-passage outcomes | tuition / cost data | Identity + latest facts traceable to verified sources | admissions requirements | application deadline | testing policy | essays and statements | recommendation letters | J.D. formats | Program offerings | Area-of-law mapping |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Albany Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Alexander Blewett III School of Law at the University of Montana | MT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| American University Washington College of Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | B | ✓ | B | — |
| Appalachian School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Atlanta's John Marshall Law School | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Ave Maria School of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Barry University School of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Baylor Law School | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| Belmont University College of Law | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Benjamin N. Cardozo School of Law, Yeshiva University | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Boston College Law School | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | NP |
| Boston University School of Law | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Brooklyn Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| California Western School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Campbell University School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Capital University Law School | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Case Western Reserve University School of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cecil C. Humphreys School of Law | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Chapman University Dale E. Fowler School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Charleston School of Law | SC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | B | B | B | ✓ | B | — |
| Chicago-Kent College of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| City University of New York School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cleveland State University College of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| College of Law - University of Cincinnati | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Columbia Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Columbus School of Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cornell Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Creighton School of Law | NE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | B | B | B | ✓ | B | — |
| DePaul University College of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Drake University Law School | IA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Drexel University Thomas R. Kline School of Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | F | — |
| Duke Law School | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Elon University School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Emory University School of Law | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Faulkner University, Thomas Goode Jones School of Law | AL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | ✓ | B | B | ✓ | B | — |
| Florida A&M University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Florida International University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | NP |
| Florida State University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Fordham University School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| George Mason University, Antonin Scalia Law School | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Georgetown Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Georgia State University College of Law | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Golden Gate University School of Law | CA | ✓ | ✓ | NA | ✓ | NA | NA | NA | NA | NA | NA | NA | NA | NA | — | F | — |
| Gonzaga University School of Law | WA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| Harvard Law School | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| High Point University Kenneth F. Kahn School of Law | NC | ✓ | ✓ | NA | NA | NA | NA | NA | NA | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | NP |
| Howard University School of Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Indiana University Maurer School of Law | IN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Inter American University of Puerto Rico - Law School | PR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | B | B | B | ✓ | B | — |
| J. Reuben Clark Law School | UT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | B | — |
| Jacksonville University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | — |
| LMU Loyola Law School | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| LSU Paul M. Hebert Law Center | LA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Levin College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| Lewis & Clark Law School | OR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Liberty School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Lincoln Memorial University Duncan School of Law | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | — |
| Louis D. Brandeis School of Law | KY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Loyola University Chicago School of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Loyola University New Orleans College of Law | LA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Marquette University Law School | WI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Maurice A. Deane School of Law at Hofstra University | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| McGeorge School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Mercer University School of Law | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| Michigan State University College of Law | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | ✓ | ✓ | ✓ | ✓ | ✓ |
| Mississippi College School of Law | MS | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Mitchell Hamline School of Law | MN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Moritz College of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| NYU School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| New England Law | Boston | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| New York Law School | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| North Carolina Central University School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | F | F | F | ✓ | ✓ | ✓ |
| Northeastern University School of Law | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Northern Illinois University College of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Northern Kentucky University Salmon P. Chase College of Law | KY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | NP |
| Northwestern University Pritzker School of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Notre Dame Law School | IN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Nova Southeastern University Shepard Broad College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Ohio Northern University, Pettit College of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | F | — |
| Oklahoma City University School of Law | OK | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | F | F | ✓ | ✓ | ✓ |
| Pace University - Elisabeth Haub School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Penn State Dickinson Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Pontifical Catholic University of Puerto Rico | PR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | B | B | B | ✓ | ✓ | NP |
| Quinnipiac University School of Law | CT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Regent University School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | F | F | ✓ | ✓ | ✓ |
| Rick J. Caruso School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Robert H. McKinney School of Law | IN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Roger Williams University School of Law | RI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Rutgers Law School | NJ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| SMU Dedman School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| Saint Louis University School of Law | MO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Samford University Cumberland School of Law | AL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Sandra Day O'Connor College of Law at Arizona State University | AZ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | ✓ | F | ✓ | ✓ | ✓ | ✓ |
| Santa Clara University Law School | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Seattle University School of Law | WA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Seton Hall University School of Law | NJ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| South Texas College of Law Houston | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| Southern Illinois University Simmons Law School | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | NP |
| Southern University Law Center | LA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | ✓ | B | — |
| Southwestern Law School | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| St Thomas School of Law, University of (Minneapolis) | MN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | F | F | ✓ | ✓ | ✓ |
| St. John's University School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| St. Mary's University School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| St. Thomas University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | F | F | ✓ | ✓ | ✓ |
| Stanford Law School | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Stetson University College of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | B | B | B | ✓ | B | — |
| Suffolk University Law School | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Syracuse University College of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Temple University James E. Beasley School of Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Texas A&M University School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | ✓ | B | — |
| Texas Tech University School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | ✓ | ✓ | ✓ |
| The George Washington University Law School | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Akron School of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Alabama School of Law | AL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Chicago Law School | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Iowa College of Law | IA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Toledo College of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| The University of Tulsa College of Law | OK | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thomas M. Cooley Law School | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thomas R. Kline School of Law of Duquesne University | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Thurgood Marshall School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | B | B | B | ✓ | B | — |
| Touro University Jacob D. Fuchsberg Law Center | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | F | ✓ | ✓ | ✓ | ✓ |
| Tulane University School of Law | LA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ |
| UALR William H. Bowen School of Law | AR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| UCLA School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University at Buffalo School of Law | NY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of Arizona James E. Rogers College of Law | AZ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Arkansas School of Law | AR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Baltimore School of Law | MD | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of California – San Francisco | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of California, Berkeley School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of California, Davis School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| University of California, Irvine School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Colorado Law School | CO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Connecticut School of Law | CT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Dayton School of Law | OH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Denver Sturm College of Law | CO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Detroit Mercy School of Law | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | NP |
| University of Georgia School of Law | GA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | ✓ | F | F | ✓ | ✓ | ✓ |
| University of Houston Law Center | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Idaho College of Law | ID | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Illinois Chicago School of Law | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Illinois College of Law at Urbana-Champaign | IL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Kansas School of Law | KS | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | B | — |
| University of Kentucky J. David Rosenberg College of Law | KY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | — |
| University of Maine School of Law | ME | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Maryland Francis King Carey School of Law | MD | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Massachusetts School of Law-Dartmouth | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Miami School of Law | FL | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Michigan Law School | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| University of Minnesota Law School | MN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Mississippi School of Law | MS | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of Missouri - Kansas City School of Law | MO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of Missouri School of Law | MO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Nebraska College of Law | NE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of New Hampshire Franklin Pierce School of Law | NH | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of New Mexico School of Law | NM | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of North Carolina School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| University of North Dakota School of Law | ND | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of North Texas Dallas College of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Oklahoma College of Law | OK | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Oregon School of Law | OR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Pennsylvania Carey Law School | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| University of Pittsburgh School of Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Puerto Rico | PR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | F | F | F | ✓ | ✓ | NP |
| University of Richmond School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of San Diego, School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of San Francisco School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of South Carolina Joseph F. Rice School of Law | SC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of South Dakota | SD | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | B | B | B | B | ✓ | B | — |
| University of Southern California Gould School of Law | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Tennessee Winston College of Law | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of Texas School of Law | TX | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Utah S.J. Quinney College of Law | UT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Virginia School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| University of Washington School of Law | WA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Wisconsin Law School | WI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| University of Wyoming College of Law | WY | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| University of the District of Columbia David A. Clarke School of Law | DC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ |
| Vanderbilt University Law School | TN | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Vermont Law and Graduate School | VT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | B | ✓ | ✓ | B | — |
| Villanova University Charles Widger School of Law | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | F | — |
| Wake Forest University School of Law | NC | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Washburn University School of Law | KS | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Washington University School of Law (WashU Law) | MO | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Washington and Lee University School of Law | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | F | F | F | F | ✓ | F | — |
| Wayne State University Law School | MI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | F | — |
| West Virginia University College of Law | WV | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | ✓ | ✓ | ✓ | ✓ | B | — |
| Western New England University School of Law | MA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Western State College of Law at Westcliff University | CA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Widener University Commonwealth Law School | PA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Widener University Delaware Law School | DE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Willamette University School of Law | OR | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| William & Mary Law School | VA | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| William S. Boyd School of Law, University of Nevada Las Vegas | NV | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | R | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| William S. Richardson School of Law | HI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | B | — |
| Wilmington University School of Law | DE | ✓ | ✓ | ✓ | NA | NA | NA | ✓ | ✓ | ✓ | F | ✓ | ✓ | ✓ | ✓ | F | — |
| Yale Law School | CT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
