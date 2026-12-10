# Case-by-case results

All amounts are PHP. PASS/FAIL uses the independent final-only decimal half-up reference. Staged-policy checks are separate columns. Reject observations preserve original error classes; equivalent rejection is a validation match.

| Case | Distance input | Passenger input | Final reference | Staged reference | Baseline actual | Baseline final / staged | Engineered actual | Engineered final / staged |
|---|---|---|---|---|---|---|---|---|
| regular: below first km | 0.5 | "regular" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| regular: first km | 1 | "regular" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| regular: 3 km | 3 | "regular" | 25 | 25 | 25 | PASS / PASS | 25 | PASS / PASS |
| regular: 5 km | 5 | "regular" | 35 | 35 | 35 | PASS / PASS | 35 | PASS / PASS |
| regular: fractional 2.5 km | 2.5 | "regular" | 22.5 | 22.5 | 22.5 | PASS / PASS | 22.5 | PASS / PASS |
| regular: zero-distance contract | 0 | "regular" | 15 | 15 | reject (RangeError) | FAIL / FAIL | 15 | PASS / PASS |
| student: below first km | 0.5 | "student" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| student: first km | 1 | "student" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| student: 3 km | 3 | "student" | 20 | 20 | 20 | PASS / PASS | 20 | PASS / PASS |
| student: 5 km | 5 | "student" | 28 | 28 | 28 | PASS / PASS | 28 | PASS / PASS |
| student: fractional 2.5 km | 2.5 | "student" | 18 | 18 | 18 | PASS / PASS | 18 | PASS / PASS |
| student: zero-distance contract | 0 | "student" | 15 | 15 | reject (RangeError) | FAIL / FAIL | 15 | PASS / PASS |
| senior: below first km | 0.5 | "senior" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| senior: first km | 1 | "senior" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| senior: 3 km | 3 | "senior" | 20 | 20 | 20 | PASS / PASS | 20 | PASS / PASS |
| senior: 5 km | 5 | "senior" | 28 | 28 | 28 | PASS / PASS | 28 | PASS / PASS |
| senior: fractional 2.5 km | 2.5 | "senior" | 18 | 18 | 18 | PASS / PASS | 18 | PASS / PASS |
| senior: zero-distance contract | 0 | "senior" | 15 | 15 | reject (RangeError) | FAIL / FAIL | 15 | PASS / PASS |
| pwd: below first km | 0.5 | "pwd" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| pwd: first km | 1 | "pwd" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| pwd: 3 km | 3 | "pwd" | 20 | 20 | 20 | PASS / PASS | 20 | PASS / PASS |
| pwd: 5 km | 5 | "pwd" | 28 | 28 | 28 | PASS / PASS | 28 | PASS / PASS |
| pwd: fractional 2.5 km | 2.5 | "pwd" | 18 | 18 | 18 | PASS / PASS | 18 | PASS / PASS |
| pwd: zero-distance contract | 0 | "pwd" | 15 | 15 | reject (RangeError) | FAIL / FAIL | 15 | PASS / PASS |
| default passenger | 3 | undefined | 25 | 25 | 25 | PASS / PASS | 25 | PASS / PASS |
| none/regular mapping | 3 | "none" | 25 | 25 | 25 | PASS / PASS | 25 | PASS / PASS |
| just below included boundary | 0.9999 | "regular" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| just above included boundary | 1.0001 | "regular" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| student: below minimum crossover | 1.749 | "student" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| student: exact minimum crossover | 1.75 | "student" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| student: above minimum crossover | 1.751 | "student" | 15 | 15.01 | 15 | PASS / FAIL | 15.01 | FAIL / PASS |
| student: above crossover rounding tie | 1.75125 | "student" | 15.01 | 15.01 | 15.01 | PASS / PASS | 15.01 | PASS / PASS |
| senior: below minimum crossover | 1.749 | "senior" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| senior: exact minimum crossover | 1.75 | "senior" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| senior: above minimum crossover | 1.751 | "senior" | 15 | 15.01 | 15 | PASS / FAIL | 15.01 | FAIL / PASS |
| senior: above crossover rounding tie | 1.75125 | "senior" | 15.01 | 15.01 | 15.01 | PASS / PASS | 15.01 | PASS / PASS |
| pwd: below minimum crossover | 1.749 | "pwd" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| pwd: exact minimum crossover | 1.75 | "pwd" | 15 | 15 | 15 | PASS / PASS | 15 | PASS / PASS |
| pwd: above minimum crossover | 1.751 | "pwd" | 15 | 15.01 | 15 | PASS / FAIL | 15.01 | FAIL / PASS |
| pwd: above crossover rounding tie | 1.75125 | "pwd" | 15.01 | 15.01 | 15.01 | PASS / PASS | 15.01 | PASS / PASS |
| regular rounding 1.001 | 1.001 | "regular" | 15.01 | 15.01 | 15.01 | PASS / PASS | 15 | FAIL / FAIL |
| regular rounding 1.003 | 1.003 | "regular" | 15.02 | 15.02 | 15.01 | FAIL / FAIL | 15.01 | FAIL / FAIL |
| regular rounding 1.007 | 1.007 | "regular" | 15.04 | 15.04 | 15.04 | PASS / PASS | 15.03 | FAIL / FAIL |
| regular rounding 2.001 | 2.001 | "regular" | 20.01 | 20.01 | 20.01 | PASS / PASS | 20 | FAIL / FAIL |
| regular rounding 2.003 | 2.003 | "regular" | 20.02 | 20.02 | 20.02 | PASS / PASS | 20.02 | PASS / PASS |
| regular rounding 2.005 | 2.005 | "regular" | 20.03 | 20.03 | 20.02 | FAIL / FAIL | 20.02 | FAIL / FAIL |
| regular rounding 3.333 | 3.333 | "regular" | 26.67 | 26.67 | 26.67 | PASS / PASS | 26.67 | PASS / PASS |
| regular rounding 3.335 | 3.335 | "regular" | 26.68 | 26.68 | 26.68 | PASS / PASS | 26.68 | PASS / PASS |
| student rounding 2.003 | 2.003 | "student" | 16.01 | 16.02 | 16.01 | PASS / FAIL | 16.02 | FAIL / PASS |
| student rounding 3.333 | 3.333 | "student" | 21.33 | 21.34 | 21.33 | PASS / FAIL | 21.34 | FAIL / PASS |
| senior rounding 3.333 | 3.333 | "senior" | 21.33 | 21.34 | 21.33 | PASS / FAIL | 21.34 | FAIL / PASS |
| pwd rounding 3.333 | 3.333 | "pwd" | 21.33 | 21.34 | 21.33 | PASS / FAIL | 21.34 | FAIL / PASS |
| large distance regular | 1000000000000 | "regular" | 5000000000010 | 5000000000010 | 5000000000010 | PASS / PASS | 5000000000010 | PASS / PASS |
| large distance student | 1000000000000 | "student" | 4000000000008 | 4000000000008 | 4000000000008 | PASS / PASS | 4000000000008 | PASS / PASS |
| rounding multiplication overflow | 1e+306 | "regular" | reject | reject | Infinity | FAIL / FAIL | reject (Error) | PASS / PASS |
| subtotal multiplication overflow | 1.7976931348623157e+308 | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: negative | -1 | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: negative fraction | -0.001 | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: NaN | NaN | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: Infinity | Infinity | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: negative Infinity | -Infinity | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: numeric string | "3" | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: text | "abc" | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: empty string | "" | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: null | null | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: undefined | undefined | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: boolean true | true | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: boolean false | false | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: array | [3] | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: object | {} | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: boxed number | 3 | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid distance: bigint | 3n | "regular" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid passenger: unknown | 3 | "vip" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid passenger: uppercase | 3 | "Student" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid passenger: empty | 3 | "" | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid passenger: null | 3 | null | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid passenger: number | 3 | 1 | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid passenger: boolean | 3 | false | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid passenger: array | 3 | ["student"] | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |
| invalid passenger: object | 3 | {} | reject | reject | reject (RangeError) | PASS / PASS | reject (Error) | PASS / PASS |

## Extended engineered capabilities

The baseline has no settings parameter. Every baseline extended case is explicitly skipped as unsupported; none is counted as an arithmetic failure.

| Case | Expected | Engineered actual | Result | Baseline |
|---|---|---|---|---|
| configured additional rate | 27 | 27 | PASS | UNSUPPORTED / SKIP |
| configured base fare | 30 | 30 | PASS | UNSUPPORTED / SKIP |
| configured included distance | 20 | 20 | PASS | UNSUPPORTED / SKIP |
| configured minimum | 30 | 30 | PASS | UNSUPPORTED / SKIP |
| configured student discount | 17.5 | 17.5 | PASS | UNSUPPORTED / SKIP |
| configured senior discount | 17.5 | 17.5 | PASS | UNSUPPORTED / SKIP |
| configured PWD discount | 17.5 | 17.5 | PASS | UNSUPPORTED / SKIP |
| zero-valued settings | 0 | 0 | PASS | UNSUPPORTED / SKIP |
| 100 percent discount with minimum | 15 | 15 | PASS | UNSUPPORTED / SKIP |
| MySQL decimal strings: regular | 25 | 25 | PASS | UNSUPPORTED / SKIP |
| MySQL decimal strings: student | 20 | 20 | PASS | UNSUPPORTED / SKIP |
| MySQL decimal strings: senior | 20 | 20 | PASS | UNSUPPORTED / SKIP |
| MySQL decimal strings: pwd | 20 | 20 | PASS | UNSUPPORTED / SKIP |
| missing or non-object settings: undefined | reject /Fare settings/ | Fare settings are required. | PASS | UNSUPPORTED / SKIP |
| missing or non-object settings: null | reject /Fare settings/ | Fare settings are required. | PASS | UNSUPPORTED / SKIP |
| missing or non-object settings: string | reject /Fare settings/ | Fare settings are required. | PASS | UNSUPPORTED / SKIP |
| missing or non-object settings: number | reject /Fare settings/ | Fare settings are required. | PASS | UNSUPPORTED / SKIP |
| empty settings object | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| missing setting: base_fare | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| missing setting: included_km | reject /Invalid fare setting/ | Invalid fare setting: included_km | PASS | UNSUPPORTED / SKIP |
| missing setting: rate_per_km | reject /Invalid fare setting/ | Invalid fare setting: rate_per_km | PASS | UNSUPPORTED / SKIP |
| missing setting: minimum_fare | reject /Invalid fare setting/ | Invalid fare setting: minimum_fare | PASS | UNSUPPORTED / SKIP |
| missing setting: student_discount | reject /Invalid fare setting/ | Invalid fare setting: student_discount | PASS | UNSUPPORTED / SKIP |
| missing setting: senior_discount | reject /Invalid fare setting/ | Invalid fare setting: senior_discount | PASS | UNSUPPORTED / SKIP |
| missing setting: pwd_discount | reject /Invalid fare setting/ | Invalid fare setting: pwd_discount | PASS | UNSUPPORTED / SKIP |
| invalid base setting: negative | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| invalid base setting: NaN | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| invalid base setting: Infinity | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| invalid base setting: blank | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| invalid base setting: text | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| invalid base setting: null | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| invalid base setting: boolean | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| invalid base setting: object | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| invalid base setting: array | reject /Invalid fare setting/ | Invalid fare setting: base_fare | PASS | UNSUPPORTED / SKIP |
| negative setting: included_km | reject /Invalid fare setting/ | Invalid fare setting: included_km | PASS | UNSUPPORTED / SKIP |
| negative setting: rate_per_km | reject /Invalid fare setting/ | Invalid fare setting: rate_per_km | PASS | UNSUPPORTED / SKIP |
| negative setting: minimum_fare | reject /Invalid fare setting/ | Invalid fare setting: minimum_fare | PASS | UNSUPPORTED / SKIP |
| negative setting: student_discount | reject /Invalid fare setting/ | Invalid fare setting: student_discount | PASS | UNSUPPORTED / SKIP |
| negative setting: senior_discount | reject /Invalid fare setting/ | Invalid fare setting: senior_discount | PASS | UNSUPPORTED / SKIP |
| negative setting: pwd_discount | reject /Invalid fare setting/ | Invalid fare setting: pwd_discount | PASS | UNSUPPORTED / SKIP |
| discount above 100: student_discount | reject /Discount/ | Discount cannot exceed 100%. | PASS | UNSUPPORTED / SKIP |
| discount above 100: senior_discount | reject /Discount/ | Discount cannot exceed 100%. | PASS | UNSUPPORTED / SKIP |
| discount above 100: pwd_discount | reject /Discount/ | Discount cannot exceed 100%. | PASS | UNSUPPORTED / SKIP |

## All normalized common observations

These preserve raw values, without rounding or repairing outputs in the adapters. See results.json for machine-readable data and full errors.

| Case | Baseline | Engineered |
|---|---|---|
| regular: below first km | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":0,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":0,"total":15} |
| regular: first km | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":0,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":0,"total":15} |
| regular: 3 km | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":0,"total":25} | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":0,"total":25} |
| regular: 5 km | {"base":15,"additionalKm":4,"additional":20,"subtotal":35,"discount":0,"total":35} | {"base":15,"additionalKm":4,"additional":20,"subtotal":35,"discount":0,"total":35} |
| regular: fractional 2.5 km | {"base":15,"additionalKm":1.5,"additional":7.5,"subtotal":22.5,"discount":0,"total":22.5} | {"base":15,"additionalKm":1.5,"additional":7.5,"subtotal":22.5,"discount":0,"total":22.5} |
| regular: zero-distance contract | Enter a distance greater than zero. | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":0,"total":15} |
| student: below first km | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} |
| student: first km | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} |
| student: 3 km | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":5,"total":20} | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":5,"total":20} |
| student: 5 km | {"base":15,"additionalKm":4,"additional":20,"subtotal":35,"discount":7,"total":28} | {"base":15,"additionalKm":4,"additional":20,"subtotal":35,"discount":7,"total":28} |
| student: fractional 2.5 km | {"base":15,"additionalKm":1.5,"additional":7.5,"subtotal":22.5,"discount":4.5,"total":18} | {"base":15,"additionalKm":1.5,"additional":7.5,"subtotal":22.5,"discount":4.5,"total":18} |
| student: zero-distance contract | Enter a distance greater than zero. | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} |
| senior: below first km | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} |
| senior: first km | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} |
| senior: 3 km | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":5,"total":20} | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":5,"total":20} |
| senior: 5 km | {"base":15,"additionalKm":4,"additional":20,"subtotal":35,"discount":7,"total":28} | {"base":15,"additionalKm":4,"additional":20,"subtotal":35,"discount":7,"total":28} |
| senior: fractional 2.5 km | {"base":15,"additionalKm":1.5,"additional":7.5,"subtotal":22.5,"discount":4.5,"total":18} | {"base":15,"additionalKm":1.5,"additional":7.5,"subtotal":22.5,"discount":4.5,"total":18} |
| senior: zero-distance contract | Enter a distance greater than zero. | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} |
| pwd: below first km | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} |
| pwd: first km | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} |
| pwd: 3 km | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":5,"total":20} | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":5,"total":20} |
| pwd: 5 km | {"base":15,"additionalKm":4,"additional":20,"subtotal":35,"discount":7,"total":28} | {"base":15,"additionalKm":4,"additional":20,"subtotal":35,"discount":7,"total":28} |
| pwd: fractional 2.5 km | {"base":15,"additionalKm":1.5,"additional":7.5,"subtotal":22.5,"discount":4.5,"total":18} | {"base":15,"additionalKm":1.5,"additional":7.5,"subtotal":22.5,"discount":4.5,"total":18} |
| pwd: zero-distance contract | Enter a distance greater than zero. | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":3,"total":15} |
| default passenger | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":0,"total":25} | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":0,"total":25} |
| none/regular mapping | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":0,"total":25} | {"base":15,"additionalKm":2,"additional":10,"subtotal":25,"discount":0,"total":25} |
| just below included boundary | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":0,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":0,"total":15} |
| just above included boundary | {"base":15,"additionalKm":0.00009999999999998899,"additional":0.0004999999999999449,"subtotal":15.0005,"discount":0,"total":15} | {"base":15,"additionalKm":0,"additional":0,"subtotal":15,"discount":0,"total":15} |
| student: below minimum crossover | {"base":15,"additionalKm":0.7490000000000001,"additional":3.7450000000000006,"subtotal":18.745,"discount":3.7490000000000006,"total":15} | {"base":15,"additionalKm":0.749,"additional":3.75,"subtotal":18.75,"discount":3.75,"total":15} |
| student: exact minimum crossover | {"base":15,"additionalKm":0.75,"additional":3.75,"subtotal":18.75,"discount":3.75,"total":15} | {"base":15,"additionalKm":0.75,"additional":3.75,"subtotal":18.75,"discount":3.75,"total":15} |
| student: above minimum crossover | {"base":15,"additionalKm":0.7509999999999999,"additional":3.7549999999999994,"subtotal":18.755,"discount":3.751,"total":15} | {"base":15,"additionalKm":0.751,"additional":3.76,"subtotal":18.76,"discount":3.75,"total":15.01} |
| student: above crossover rounding tie | {"base":15,"additionalKm":0.75125,"additional":3.7562499999999996,"subtotal":18.75625,"discount":3.7512500000000006,"total":15.01} | {"base":15,"additionalKm":0.751,"additional":3.76,"subtotal":18.76,"discount":3.75,"total":15.01} |
| senior: below minimum crossover | {"base":15,"additionalKm":0.7490000000000001,"additional":3.7450000000000006,"subtotal":18.745,"discount":3.7490000000000006,"total":15} | {"base":15,"additionalKm":0.749,"additional":3.75,"subtotal":18.75,"discount":3.75,"total":15} |
| senior: exact minimum crossover | {"base":15,"additionalKm":0.75,"additional":3.75,"subtotal":18.75,"discount":3.75,"total":15} | {"base":15,"additionalKm":0.75,"additional":3.75,"subtotal":18.75,"discount":3.75,"total":15} |
| senior: above minimum crossover | {"base":15,"additionalKm":0.7509999999999999,"additional":3.7549999999999994,"subtotal":18.755,"discount":3.751,"total":15} | {"base":15,"additionalKm":0.751,"additional":3.76,"subtotal":18.76,"discount":3.75,"total":15.01} |
| senior: above crossover rounding tie | {"base":15,"additionalKm":0.75125,"additional":3.7562499999999996,"subtotal":18.75625,"discount":3.7512500000000006,"total":15.01} | {"base":15,"additionalKm":0.751,"additional":3.76,"subtotal":18.76,"discount":3.75,"total":15.01} |
| pwd: below minimum crossover | {"base":15,"additionalKm":0.7490000000000001,"additional":3.7450000000000006,"subtotal":18.745,"discount":3.7490000000000006,"total":15} | {"base":15,"additionalKm":0.749,"additional":3.75,"subtotal":18.75,"discount":3.75,"total":15} |
| pwd: exact minimum crossover | {"base":15,"additionalKm":0.75,"additional":3.75,"subtotal":18.75,"discount":3.75,"total":15} | {"base":15,"additionalKm":0.75,"additional":3.75,"subtotal":18.75,"discount":3.75,"total":15} |
| pwd: above minimum crossover | {"base":15,"additionalKm":0.7509999999999999,"additional":3.7549999999999994,"subtotal":18.755,"discount":3.751,"total":15} | {"base":15,"additionalKm":0.751,"additional":3.76,"subtotal":18.76,"discount":3.75,"total":15.01} |
| pwd: above crossover rounding tie | {"base":15,"additionalKm":0.75125,"additional":3.7562499999999996,"subtotal":18.75625,"discount":3.7512500000000006,"total":15.01} | {"base":15,"additionalKm":0.751,"additional":3.76,"subtotal":18.76,"discount":3.75,"total":15.01} |
| regular rounding 1.001 | {"base":15,"additionalKm":0.0009999999999998899,"additional":0.004999999999999449,"subtotal":15.004999999999999,"discount":0,"total":15.01} | {"base":15,"additionalKm":0.001,"additional":0,"subtotal":15,"discount":0,"total":15} |
| regular rounding 1.003 | {"base":15,"additionalKm":0.0029999999999998916,"additional":0.014999999999999458,"subtotal":15.014999999999999,"discount":0,"total":15.01} | {"base":15,"additionalKm":0.003,"additional":0.01,"subtotal":15.01,"discount":0,"total":15.01} |
| regular rounding 1.007 | {"base":15,"additionalKm":0.006999999999999895,"additional":0.034999999999999476,"subtotal":15.035,"discount":0,"total":15.04} | {"base":15,"additionalKm":0.007,"additional":0.03,"subtotal":15.03,"discount":0,"total":15.03} |
| regular rounding 2.001 | {"base":15,"additionalKm":1.001,"additional":5.004999999999999,"subtotal":20.005,"discount":0,"total":20.01} | {"base":15,"additionalKm":1.001,"additional":5,"subtotal":20,"discount":0,"total":20} |
| regular rounding 2.003 | {"base":15,"additionalKm":1.0030000000000001,"additional":5.015000000000001,"subtotal":20.015,"discount":0,"total":20.02} | {"base":15,"additionalKm":1.003,"additional":5.02,"subtotal":20.02,"discount":0,"total":20.02} |
| regular rounding 2.005 | {"base":15,"additionalKm":1.005,"additional":5.0249999999999995,"subtotal":20.025,"discount":0,"total":20.02} | {"base":15,"additionalKm":1.005,"additional":5.02,"subtotal":20.02,"discount":0,"total":20.02} |
| regular rounding 3.333 | {"base":15,"additionalKm":2.333,"additional":11.665000000000001,"subtotal":26.665,"discount":0,"total":26.67} | {"base":15,"additionalKm":2.333,"additional":11.67,"subtotal":26.67,"discount":0,"total":26.67} |
| regular rounding 3.335 | {"base":15,"additionalKm":2.335,"additional":11.675,"subtotal":26.675,"discount":0,"total":26.68} | {"base":15,"additionalKm":2.335,"additional":11.68,"subtotal":26.68,"discount":0,"total":26.68} |
| student rounding 2.003 | {"base":15,"additionalKm":1.0030000000000001,"additional":5.015000000000001,"subtotal":20.015,"discount":4.003,"total":16.01} | {"base":15,"additionalKm":1.003,"additional":5.02,"subtotal":20.02,"discount":4,"total":16.02} |
| student rounding 3.333 | {"base":15,"additionalKm":2.333,"additional":11.665000000000001,"subtotal":26.665,"discount":5.333,"total":21.33} | {"base":15,"additionalKm":2.333,"additional":11.67,"subtotal":26.67,"discount":5.33,"total":21.34} |
| senior rounding 3.333 | {"base":15,"additionalKm":2.333,"additional":11.665000000000001,"subtotal":26.665,"discount":5.333,"total":21.33} | {"base":15,"additionalKm":2.333,"additional":11.67,"subtotal":26.67,"discount":5.33,"total":21.34} |
| pwd rounding 3.333 | {"base":15,"additionalKm":2.333,"additional":11.665000000000001,"subtotal":26.665,"discount":5.333,"total":21.33} | {"base":15,"additionalKm":2.333,"additional":11.67,"subtotal":26.67,"discount":5.33,"total":21.34} |
| large distance regular | {"base":15,"additionalKm":999999999999,"additional":4999999999995,"subtotal":5000000000010,"discount":0,"total":5000000000010} | {"base":15,"additionalKm":999999999999,"additional":4999999999995,"subtotal":5000000000010,"discount":0,"total":5000000000010} |
| large distance student | {"base":15,"additionalKm":999999999999,"additional":4999999999995,"subtotal":5000000000010,"discount":1000000000002,"total":4000000000008} | {"base":15,"additionalKm":999999999999,"additional":4999999999995,"subtotal":5000000000010,"discount":1000000000002,"total":4000000000008} |
| rounding multiplication overflow | {"base":15,"additionalKm":1e+306,"additional":5e+306,"subtotal":5e+306,"discount":0,"total":"Infinity"} | Calculated fare is too large. |
| subtotal multiplication overflow | Enter a smaller distance. | Calculated fare is too large. |
| invalid distance: negative | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: negative fraction | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: NaN | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: Infinity | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: negative Infinity | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: numeric string | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: text | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: empty string | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: null | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: undefined | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: boolean true | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: boolean false | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: array | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: object | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: boxed number | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid distance: bigint | Enter a distance greater than zero. | Distance must be a valid non-negative number. |
| invalid passenger: unknown | Select a valid passenger type. | Invalid discount type. |
| invalid passenger: uppercase | Select a valid passenger type. | Invalid discount type. |
| invalid passenger: empty | Select a valid passenger type. | Invalid discount type. |
| invalid passenger: null | Select a valid passenger type. | Invalid discount type. |
| invalid passenger: number | Select a valid passenger type. | Invalid discount type. |
| invalid passenger: boolean | Select a valid passenger type. | Invalid discount type. |
| invalid passenger: array | Select a valid passenger type. | Invalid discount type. |
| invalid passenger: object | Select a valid passenger type. | Invalid discount type. |
