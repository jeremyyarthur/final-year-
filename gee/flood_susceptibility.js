/**************************************************************************
 * AsaaseCheck — Flood Susceptibility Model for Accra (Random Forest)
 * Google Earth Engine Code Editor script (https://code.earthengine.google.com)
 *
 * What it does
 *   1. Builds a flood inventory (flooded / not flooded) for the June 2026 floods
 *   2. Builds 8 flood conditioning factors from free satellite datasets
 *   3. Trains a Random Forest on 70% of sample points, tests on 30%
 *   4. Reports AUC, ROC curve, confusion matrix and feature importance
 *   5. Produces a 4-class flood susceptibility map and exports it for the app
 *
 * Run it: paste into the Code Editor, press Run, then start the export tasks
 * in the "Tasks" tab (right-hand panel).
 **************************************************************************/

// ---------------------------------------------------------------------------
// 0. SETTINGS
// ---------------------------------------------------------------------------
var aoi = ee.Geometry.Rectangle([-0.45, 5.47, 0.10, 5.80]); // Greater Accra study area
var SCALE = 30;          // analysis resolution in metres
var SEED = 42;           // keeps results repeatable
var POINTS_PER_CLASS = 500;

// Flood inventory source:
//   false = detect June 2026 flooding from Sentinel-1 radar (works out of the box)
//   true  = use the official Copernicus EMS flood extent uploaded as an asset
var USE_EMS = false;
var EMS_ASSET = 'projects/YOUR_PROJECT/assets/ems_accra_flood_june2026'; // change if USE_EMS = true

// Dates around the 28–29 June 2026 floods
var PRE_START = '2026-05-01', PRE_END = '2026-06-25';
var POST_START = '2026-06-28', POST_END = '2026-07-10';

Map.centerObject(aoi, 11);

// ---------------------------------------------------------------------------
// 1. BASE LAYERS (land/water masks, elevation)
// ---------------------------------------------------------------------------
var worldcover = ee.ImageCollection('ESA/WorldCover/v200').first().select('Map').clip(aoi);
var land = worldcover.neq(80);                       // 80 = permanent water bodies (incl. sea)

var jrc = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').unmask(0);
var permanentWater = jrc.gt(80);

var demCol = ee.ImageCollection('COPERNICUS/DEM/GLO30').filterBounds(aoi).select('DEM');
var dem = demCol.mosaic().setDefaultProjection(demCol.first().projection())
  .rename('elevation').clip(aoi);
var slope = ee.Terrain.slope(dem).rename('slope');

// ---------------------------------------------------------------------------
// 2. FLOOD INVENTORY (the "labels")
// ---------------------------------------------------------------------------
var flood;
if (USE_EMS) {
  // Official Copernicus EMS flood polygons (download from emergency.copernicus.eu,
  // upload the shapefile to Earth Engine Assets, then set EMS_ASSET above)
  var ems = ee.FeatureCollection(EMS_ASSET);
  flood = ee.Image(0).byte().paint(ems, 1).clip(aoi);
} else {
  // Sentinel-1 radar change detection: water appears dark in radar images,
  // so areas that became much darker after the floods are mapped as flooded.
  var s1 = ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'))
    .select('VH');
  var smooth = function (img) { return img.focal_mean({radius: 50, units: 'meters'}); };
  var before = smooth(s1.filterDate(PRE_START, PRE_END).median()).clip(aoi);
  var after = smooth(s1.filterDate(POST_START, POST_END).median()).clip(aoi);
  print('Sentinel-1 images before / after:',
        s1.filterDate(PRE_START, PRE_END).size(), s1.filterDate(POST_START, POST_END).size());

  var detected = after.subtract(before).lt(-3)       // got at least 3 dB darker
    .and(after.lt(-18))                              // and is now dark like water
    .and(permanentWater.not())                       // not a river/lagoon/sea already
    .and(slope.lt(5));                               // floods sit on flat ground
  detected = detected.selfMask();
  detected = detected.updateMask(detected.connectedPixelCount(25).gte(8)); // drop speckle
  flood = detected.unmask(0).clip(aoi);
}
flood = flood.rename('flood').toInt().updateMask(land);

// ---------------------------------------------------------------------------
// 3. FLOOD CONDITIONING FACTORS
// ---------------------------------------------------------------------------
var merit = ee.Image('MERIT/Hydro/v1_0_1');
var upa = merit.select('upa');                       // upstream drainage area (km²)

// Height Above Nearest Drainage: how far above the nearest stream a point is
var hand = merit.select('hnd').rename('hand');

// Topographic Wetness Index: where water tends to collect
var slopeRad = slope.multiply(Math.PI / 180);
var twi = upa.multiply(1e6).divide(90).log()
  .subtract(slopeRad.tan().max(0.001).log()).rename('twi');

// Distance to streams (streams = cells draining more than 1 km²)
var streams = upa.gt(1).unmask(0).reproject({crs: 'EPSG:32630', scale: SCALE});
var distStream = streams.fastDistanceTransform(512).sqrt()
  .multiply(SCALE).rename('dist_stream');

// Land cover (ESA WorldCover classes: built-up, trees, grass, cropland, wetland...)
var landcover = worldcover.rename('landcover');

// Vegetation (NDVI) from Sentinel-2, dry season 2025/26
var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(aoi).filterDate('2025-11-01', '2026-03-31')
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20));
var ndvi = s2.median().normalizedDifference(['B8', 'B4']).rename('ndvi');

// Average annual rainfall 2015–2024 (CHIRPS)
var rainfall = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY')
  .filterDate('2015-01-01', '2025-01-01').select('precipitation')
  .sum().divide(10).rename('rainfall');

var factors = ee.Image.cat([dem, slope, twi, hand, distStream, landcover, ndvi, rainfall])
  .clip(aoi).updateMask(land);
var bands = factors.bandNames();
print('Conditioning factors:', bands);

// ---------------------------------------------------------------------------
// 4. SAMPLE POINTS AND 70/30 SPLIT
// ---------------------------------------------------------------------------
var samples = factors.addBands(flood).stratifiedSample({
  numPoints: POINTS_PER_CLASS, classBand: 'flood', region: aoi,
  scale: SCALE, seed: SEED, geometries: true, tileScale: 4
}).randomColumn('rand', SEED);

var train = samples.filter(ee.Filter.lt('rand', 0.7));
var test = samples.filter(ee.Filter.gte('rand', 0.7));
print('Training points:', train.size(), 'Test points:', test.size());
print('Flooded / not flooded in sample:',
      samples.filter(ee.Filter.eq('flood', 1)).size(),
      samples.filter(ee.Filter.eq('flood', 0)).size());

// ---------------------------------------------------------------------------
// 5. TRAIN THE RANDOM FOREST
// ---------------------------------------------------------------------------
var rf = ee.Classifier.smileRandomForest({numberOfTrees: 200, seed: SEED})
  .setOutputMode('PROBABILITY')
  .train({features: train, classProperty: 'flood', inputProperties: bands});

print('Feature importance (higher = more influential):', ee.Dictionary(rf.explain().get('importance')));

// ---------------------------------------------------------------------------
// 6. VALIDATION ON THE 30% TEST SET: ROC curve, AUC, confusion matrix
// ---------------------------------------------------------------------------
var tested = test.classify(rf, 'prob');
var nPos = tested.filter(ee.Filter.eq('flood', 1)).size();
var nNeg = tested.filter(ee.Filter.eq('flood', 0)).size();

var roc = ee.FeatureCollection(ee.List.sequence(0, 1.02, 0.02).map(function (t) {
  t = ee.Number(t);
  var tp = tested.filter(ee.Filter.and(ee.Filter.eq('flood', 1), ee.Filter.gte('prob', t))).size();
  var fp = tested.filter(ee.Filter.and(ee.Filter.eq('flood', 0), ee.Filter.gte('prob', t))).size();
  return ee.Feature(null, {threshold: t,
                           tpr: ee.Number(tp).divide(nPos),
                           fpr: ee.Number(fp).divide(nNeg)});
}));
var fprs = roc.aggregate_array('fpr'), tprs = roc.aggregate_array('tpr');
var auc = ee.List.sequence(0, fprs.size().subtract(2)).map(function (i) {
  i = ee.Number(i);
  var x1 = ee.Number(fprs.get(i)), x2 = ee.Number(fprs.get(i.add(1)));
  var y1 = ee.Number(tprs.get(i)), y2 = ee.Number(tprs.get(i.add(1)));
  return x1.subtract(x2).multiply(y1.add(y2)).divide(2);
}).reduce(ee.Reducer.sum());
print('AUC (0.7–0.8 good, 0.8–0.9 very good, >0.9 excellent):', auc);

print(ui.Chart.feature.byFeature(roc, 'fpr', ['tpr'])
  .setChartType('LineChart')
  .setOptions({title: 'ROC curve — flood susceptibility (test set)',
               hAxis: {title: 'False positive rate'}, vAxis: {title: 'True positive rate'},
               legend: {position: 'none'}, pointSize: 2}));

var withPred = tested.map(function (f) {
  return f.set('pred', ee.Number(f.get('prob')).gte(0.5).toInt());
});
var cm = withPred.errorMatrix('flood', 'pred');
print('Confusion matrix (rows = actual, cols = predicted):', cm);
print('Accuracy:', cm.accuracy(), 'Kappa:', cm.kappa());
print('Precision (per class):', cm.consumersAccuracy(), 'Recall (per class):', cm.producersAccuracy());

// ---------------------------------------------------------------------------
// 7. SUSCEPTIBILITY MAP (4 classes)
// ---------------------------------------------------------------------------
var probability = factors.classify(rf).rename('probability');
// 1 = low (<0.25), 2 = moderate, 3 = high, 4 = very high (>0.75)
var susClass = probability.gt(0.25).add(probability.gt(0.5)).add(probability.gt(0.75))
  .add(1).toInt().rename('class');

var palette = ['1a9850', 'fee08b', 'fc8d59', 'd73027'];
Map.addLayer(flood.selfMask(), {palette: ['0000ff']}, 'Flood inventory (June 2026)', false);
Map.addLayer(probability, {min: 0, max: 1, palette: palette}, 'Flood probability', false);
Map.addLayer(susClass, {min: 1, max: 4, palette: palette}, 'Flood susceptibility class');

// ---------------------------------------------------------------------------
// 8. EXPORTS (start them in the Tasks tab)
// ---------------------------------------------------------------------------
// a) Test-set predictions, for your own AUC check in Python/Excel and for Chapter 4
Export.table.toDrive({collection: withPred, description: 'asaasecheck_test_predictions',
                      fileFormat: 'CSV', selectors: ['flood', 'prob', 'pred']});
// b) ROC points, for the ROC chart in Chapter 4
Export.table.toDrive({collection: roc, description: 'asaasecheck_roc_points',
                      fileFormat: 'CSV', selectors: ['threshold', 'fpr', 'tpr']});
// c) Susceptibility map as a GeoTIFF (for figures)
Export.image.toDrive({image: susClass, description: 'asaasecheck_flood_susceptibility',
                      region: aoi, scale: SCALE, maxPixels: 1e10});
// d) Susceptibility zones as GeoJSON polygons — this is what AsaaseCheck reads
var zones = susClass.reduceToVectors({
  geometry: aoi, scale: 90, geometryType: 'polygon', labelProperty: 'class',
  maxPixels: 1e10, bestEffort: true, tileScale: 4
});
Export.table.toDrive({collection: zones, description: 'asaasecheck_flood_zones',
                      fileFormat: 'GeoJSON'});

// e) Observed flood extent (the training inventory) — shown in the app as evidence
var extent = flood.selfMask().reduceToVectors({
  geometry: aoi, scale: 30, geometryType: 'polygon', maxPixels: 1e10, bestEffort: true, tileScale: 4
}).map(function (f) { return f.set('event', '28–29 June 2026'); });
Export.table.toDrive({collection: extent, description: 'asaasecheck_flood_extent_2026', fileFormat: 'GeoJSON'});
