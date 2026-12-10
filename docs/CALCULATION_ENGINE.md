# Calculation engine

Confirmed industrial rules extracted from the V101 web specification:

- Liquid delivered cost per unit: `(fuel price + transport) × (1 + maintenance percent) + pre-heat`; the documented reference example uses transport 2.36, maintenance 1%, and pre-heat 2 for FO/LDO/tyre oil.
- LPG cost per displaced fuel unit: `(HPCL LPG price - net-off) × kg-LPG-per-fuel-unit factor`.
- Savings per unit is liquid all-in cost minus LPG cost. Multiply by hourly, daily, monthly consumption; annual estimate is monthly × 12.
- LPG factor is taken from the fuel master when present. The prototype also states a derived rule `NCV × efficiency ÷ (11,300 × 95%)` for fuels without a factor. It stores NCV per kg plus density while lead quantity can be per litre; the exact density conversion for such fuels must be confirmed before production calculations.
- CO2 avoided is current-fuel consumption × fuel CO2 factor minus LPG kg × 2.9816 kg CO2/kg LPG.
- Priority bands: High ≥70, Medium 45–69, Low <45. The five factor maxima are 30/20/15/15/20.

These expressions are being implemented with decimal-safe arithmetic. Do not seed the prototype price snapshots as real operational pricing. Retail GST/discount/margin and TEaaS estimates need separate formula extraction and tests before implementation; retail margin remains Admin-only in storage responses.
