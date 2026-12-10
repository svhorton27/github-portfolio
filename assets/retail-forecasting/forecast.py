# Core workflow reconstructed from May 2026 notebook PDF.
# Requires us_retail_sales.csv. Date construction and clipped plotting lines reconstructed.

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
from statsmodels.tsa.seasonal import seasonal_decompose
from statsmodels.tsa.holtwinters import ExponentialSmoothing
from sklearn.metrics import mean_squared_error

retail = pd.read_csv("us_retail_sales.csv")
retail_long = retail.melt(
    id_vars=["YEAR"], var_name="Month", value_name="Sales"
)
month_map = {
    "JAN": 1, "FEB": 2, "MAR": 3, "APR": 4,
    "MAY": 5, "JUN": 6, "JUL": 7, "AUG": 8,
    "SEP": 9, "OCT": 10, "NOV": 11, "DEC": 12
}
retail_long["Month_Num"] = retail_long["Month"].map(month_map)
retail_long["Date"] = pd.to_datetime(dict(
    year=retail_long["YEAR"],
    month=retail_long["Month_Num"], day=1
))
retail_long = retail_long.sort_values("Date").set_index("Date")[["Sales"]]
retail_long.index.freq = "MS"
print(retail_long.isna().sum())
retail_long = retail_long.dropna(subset=["Sales"])
retail_long["Sales"] = pd.to_numeric(retail_long["Sales"])
retail_long = retail_long.asfreq("MS")

plt.figure(figsize=(12,6))
plt.plot(retail_long.index, retail_long["Sales"])
plt.title("Monthly U.S. Retail Sales (1992–2021)")
plt.xlabel("Year")
plt.ylabel("Retail Sales")
plt.grid(True)
plt.show()

retail_long["Trend"] = retail_long["Sales"].rolling(window=12).mean()
plt.figure(figsize=(12,6))
plt.plot(retail_long.index, retail_long["Sales"], label="Actual Sales")
plt.plot(retail_long.index, retail_long["Trend"], color="red",
         linewidth=2, label="12-month moving average")
plt.legend()
plt.show()

decomposition = seasonal_decompose(retail_long["Sales"], model="additive", period=12)
decomposition.plot()
plt.show()

train = retail_long.loc[:"2020-06-01"]
test = retail_long.loc["2020-07-01":"2021-06-01"]
print("Training size:", len(train))
print("Test size:", len(test))

model = ExponentialSmoothing(
    train["Sales"],
    trend="add",
    seasonal="add",
    seasonal_periods=12
).fit()
predictions = model.forecast(steps=12)

results = pd.DataFrame({
    "Actual Sales": test["Sales"],
    "Predicted Sales": predictions
})
results["Error"] = results["Actual Sales"] - results["Predicted Sales"]
rmse = np.sqrt(mean_squared_error(test["Sales"], predictions))
print("RMSE:", round(rmse, 2))

plt.figure(figsize=(10,5))
plt.plot(test.index, test["Sales"], marker="o", label="Actual Sales")
plt.plot(predictions.index, predictions, marker="o", label="Predicted Sales")
plt.title("Actual vs Predicted Retail Sales: July 2020 to June 2021")
plt.legend()
plt.grid(True)
plt.show()
