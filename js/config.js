// AsaaseCheck — model settings (see Chapter 3, Section 3.8)
// Change these values here; the rest of the app reads them.

// AHP weights (Saaty, 1980). Consistency ratio CR = 0.007.
export const WEIGHTS = {
  flood: 0.376,    // Flood susceptibility (machine learning model)
  water: 0.215,    // Waterway proximity
  landuse: 0.215,  // Past land use (land-use history assessment)
  terrain: 0.121,  // Low-lying terrain
  coast: 0.074     // Coastal exposure
};

// Points per rating
export const POINTS = { high: 100, medium: 55, low: 10 };

// Overall rating thresholds on the 0–100 score
export const OVERALL = { high: 55, medium: 30 };

// Criterion thresholds
export const RULES = {
  waterwayHigh: 30,       // metres
  waterwayMedium: 100,
  landuseNear: 300,       // metres to a recorded site
  terrainHigh: 10,        // metres above sea level
  terrainValleyHigh: 18,  // valley floor counts as high below this
  valleyDistance: 120,    // metres from a waterway = valley floor
  terrainMedium: 25,
  coastHigh: 150,
  coastMedium: 500,
  formerWaterShare: 0.25  // water in >= 25% of observations in any decade
};

export const CRITERIA = {
  flood: "Flood susceptibility",
  water: "Waterway proximity",
  landuse: "Past land use",
  terrain: "Low-lying terrain",
  coast: "Coastal exposure"
};

export const FLOOD_CLASSES = { 1: "Low", 2: "Moderate", 3: "High", 4: "Very high" };
export const LANDCOVER_LABELS = { water: "Water / wetland", vegetation: "Vegetation", bare: "Bare or open land", built: "Built-up" };

export const STUDY_AREA = { west: -0.45, south: 5.47, east: 0.10, north: 5.80, center: [5.60, -0.20] };
