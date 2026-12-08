/**************************************************************************
 * AsaaseCheck — Land-use history layers (Chapter 3, Section 3.7)
 * Google Earth Engine Code Editor script (https://code.earthengine.google.com)
 *
 * Produces, for Greater Accra:
 *   A. Water history per decade (JRC Global Surface Water)  -> water_history.geojson
 *   B. Land-cover maps 1990/2000/2010/2020 (Random Forest)  -> landcover_timeline.geojson
 *      + reference points for the accuracy assessment        -> validation_points_YEAR.csv
 *   C. Elevation grid for the app (Copernicus GLO-30)        -> elevation_grid (GeoJSON)
 *   D. "Then vs now" image links for documented dumpsites
 *
 * Start the exports in the Tasks tab, download them from Google Drive into
 * the project's  exports/  folder, then run:  python tools/import_gee_exports.py
 **************************************************************************/

var aoi = ee.Geometry.Rectangle([-0.45, 5.47, 0.10, 5.80]);
var SEED = 42;
Map.centerObject(aoi, 11);

/* ======================================================================
 * A. WATER HISTORY (JRC Global Surface Water, yearly history 1984-2021)
 *    Share of years in each decade in which water was present.
 * ==================================================================== */
var yearly = ee.ImageCollection('JRC/GSW1_4/YearlyHistory');
function decadeShare(start, end) {
  var c = yearly.filter(ee.Filter.calendarRange(start, end, 'year'));
  var water = c.map(function (img) { return img.select('waterClass').gte(2).unmask(0); }); // 2 seasonal, 3 permanent
  return water.mean().clip(aoi);
}
var decades = ee.Image.cat([
  decadeShare(1984, 1989).rename('d1980s'),
  decadeShare(1990, 1999).rename('d1990s'),
  decadeShare(2000, 2009).rename('d2000s'),
  decadeShare(2010, 2019).rename('d2010s'),
  decadeShare(2020, 2021).rename('d2020s')
]);
var everWater = decades.reduce(ee.Reducer.max()).gte(0.25);
Map.addLayer(decades.select('d1980s').updateMask(everWater), {min: 0, max: 1, palette: ['c6dbef', '08519c']}, 'Water 1980s', false);
Map.addLayer(decades.select('d2020s').updateMask(everWater), {min: 0, max: 1, palette: ['c6dbef', '08519c']}, 'Water 2020s', false);

// Encode the five decade shares (rounded to 10%) into one integer so areas with
// the same history become one polygon, then decode them into properties.
var q = decades.multiply(10).round().toInt();
var code = q.select('d1980s')
  .add(q.select('d1990s').multiply(11)).add(q.select('d2000s').multiply(121))
  .add(q.select('d2010s').multiply(1331)).add(q.select('d2020s').multiply(14641))
  .updateMask(everWater).toInt().rename('code');
var waterPolys = code.reduceToVectors({geometry: aoi, scale: 30, labelProperty: 'code', maxPixels: 1e10, bestEffort: true, tileScale: 4})
  .map(function (f) {
    var c = ee.Number(f.get('code'));
    var digit = function (k) { return c.divide(Math.pow(11, k)).floor().mod(11).divide(10); };
    var latest = digit(4);
    return f.set({
      name: ee.Algorithms.If(latest.gte(0.25), 'Water today', 'Former water (JRC record)'),
      decades: ee.Dictionary({'1980s': digit(0), '1990s': digit(1), '2000s': digit(2), '2010s': digit(3), '2020s': latest})
    });
  });
Export.table.toDrive({collection: waterPolys, description: 'asaasecheck_water_history', fileFormat: 'GeoJSON'});

/* ======================================================================
 * B. LAND-COVER TIMELINE (Random Forest on Landsat / Sentinel-2)
 *    Classes: 0 water, 1 vegetation, 2 bare/open land, 3 built-up
 * ==================================================================== */
// TRAINING DATA: for each epoch, draw points with the geometry tools (as a
// FeatureCollection) with an integer property "lc" (0-3), ~100 points per class,
// labelled by visual interpretation. Save each as an asset and set the IDs here.
var TRAINING = {
  1990: 'projects/YOUR_PROJECT/assets/training_1990',
  2000: 'projects/YOUR_PROJECT/assets/training_2000',
  2010: 'projects/YOUR_PROJECT/assets/training_2010',
  2020: 'projects/YOUR_PROJECT/assets/training_2020'
};
var CLASS_NAMES = ['water', 'vegetation', 'bare', 'built'];

// Landsat Collection 2 Level-2 surface reflectance, harmonised band names
function prepL57(img) {
  var qa = img.select('QA_PIXEL');
  var clear = qa.bitwiseAnd(1 << 3).eq(0).and(qa.bitwiseAnd(1 << 4).eq(0));
  return img.select(['SR_B1', 'SR_B2', 'SR_B3', 'SR_B4', 'SR_B5', 'SR_B7'], ['blue', 'green', 'red', 'nir', 'swir1', 'swir2'])
    .multiply(0.0000275).add(-0.2).updateMask(clear);
}
function prepL89(img) {
  var qa = img.select('QA_PIXEL');
  var clear = qa.bitwiseAnd(1 << 3).eq(0).and(qa.bitwiseAnd(1 << 4).eq(0));
  return img.select(['SR_B2', 'SR_B3', 'SR_B4', 'SR_B5', 'SR_B6', 'SR_B7'], ['blue', 'green', 'red', 'nir', 'swir1', 'swir2'])
    .multiply(0.0000275).add(-0.2).updateMask(clear);
}
function composite(year) {
  var start = (year - 2) + '-01-01', end = (year + 1) + '-12-31';
  var dry = ee.Filter.calendarRange(11, 3, 'month');          // Nov-Mar dry season
  var l5 = ee.ImageCollection('LANDSAT/LT05/C02/T1_L2').filterBounds(aoi).filterDate(start, end).filter(dry).map(prepL57);
  var l7 = ee.ImageCollection('LANDSAT/LE07/C02/T1_L2').filterBounds(aoi).filterDate(start, end).filter(dry).map(prepL57);
  var l8 = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2').filterBounds(aoi).filterDate(start, end).filter(dry).map(prepL89);
  var l9 = ee.ImageCollection('LANDSAT/LC09/C02/T1_L2').filterBounds(aoi).filterDate(start, end).filter(dry).map(prepL89);
  var img = l5.merge(l7).merge(l8).merge(l9).median().clip(aoi);
  var ndvi = img.normalizedDifference(['nir', 'red']).rename('ndvi');    // Tucker (1979)
  var ndwi = img.normalizedDifference(['green', 'nir']).rename('ndwi');  // McFeeters (1996)
  var ndbi = img.normalizedDifference(['swir1', 'nir']).rename('ndbi');  // Zha et al. (2003)
  return img.addBands([ndvi, ndwi, ndbi]);
}
var FEATURES = ['blue', 'green', 'red', 'nir', 'swir1', 'swir2', 'ndvi', 'ndwi', 'ndbi'];

var maps = {};
[1990, 2000, 2010, 2020].forEach(function (year) {
  var img = composite(year);
  Map.addLayer(img, {bands: ['red', 'green', 'blue'], min: 0, max: 0.25}, 'Landsat ' + year, false);
  var pts = ee.FeatureCollection(TRAINING[year]);
  var samples = img.select(FEATURES).sampleRegions({collection: pts, properties: ['lc'], scale: 30, tileScale: 4})
    .randomColumn('rand', SEED);
  var train = samples.filter(ee.Filter.lt('rand', 0.7));
  var hold = samples.filter(ee.Filter.gte('rand', 0.7));
  var rf = ee.Classifier.smileRandomForest({numberOfTrees: 100, seed: SEED})
    .train({features: train, classProperty: 'lc', inputProperties: FEATURES});
  var lc = img.select(FEATURES).classify(rf).rename('lc').toInt();
  maps[year] = lc;
  Map.addLayer(lc, {min: 0, max: 3, palette: ['4285f4', '34a853', 'c58b4c', '9aa0a6']}, 'Land cover ' + year, false);

  // Quick indicative accuracy on held-out training points
  var cm = hold.classify(rf).errorMatrix('lc', 'classification');
  print('Land cover ' + year + ' — indicative accuracy (held-out training points):', cm.accuracy(), 'kappa', cm.kappa());

  // Independent reference sample for the proper accuracy assessment (Olofsson et al., 2014):
  // 50 random points per mapped class. Label each in Google Earth Pro (column "reference")
  // without looking at the map, then run tools/accuracy.py
  var val = lc.stratifiedSample({numPoints: 50, classBand: 'lc', region: aoi, scale: 30, seed: SEED + year, geometries: true})
    .map(function (f) {
      var xy = f.geometry().coordinates();
      return f.set({year: year, map_class: f.get('lc'), lng: xy.get(0), lat: xy.get(1), reference: ''});
    });
  Export.table.toDrive({collection: val, description: 'asaasecheck_validation_points_' + year,
                        fileFormat: 'CSV', selectors: ['year', 'lat', 'lng', 'map_class', 'reference']});
  Export.image.toDrive({image: lc, description: 'asaasecheck_landcover_' + year, region: aoi, scale: 30, maxPixels: 1e10});
});

// Combine the four maps into one timeline code per pixel, vectorise, decode
var timeline = maps[1990].add(maps[2000].multiply(4)).add(maps[2010].multiply(16)).add(maps[2020].multiply(64))
  .toInt().rename('code');
var names = ee.List(CLASS_NAMES);
var lcPolys = timeline.reduceToVectors({geometry: aoi, scale: 60, labelProperty: 'code', maxPixels: 1e10, bestEffort: true, tileScale: 4})
  .map(function (f) {
    var c = ee.Number(f.get('code'));
    var at = function (k) { return names.get(c.divide(Math.pow(4, k)).floor().mod(4)); };
    return f.set({name: 'Land-cover timeline', epochs: ee.Dictionary({'1990': at(0), '2000': at(1), '2010': at(2), '2020': at(3)})});
  });
Export.table.toDrive({collection: lcPolys, description: 'asaasecheck_landcover_timeline', fileFormat: 'GeoJSON'});

/* ======================================================================
 * C. ELEVATION GRID for the app (Copernicus GLO-30), 0.0025° steps
 * ==================================================================== */
var demCol = ee.ImageCollection('COPERNICUS/DEM/GLO30').filterBounds(aoi).select('DEM');
var dem = demCol.mosaic().setDefaultProjection(demCol.first().projection());
var grid = dem.reproject({crs: 'EPSG:4326', crsTransform: [0.0025, 0, -0.45, 0, -0.0025, 5.80]})
  .sampleRectangle({region: aoi, defaultValue: 0});
Export.table.toDrive({collection: ee.FeatureCollection([grid]), description: 'asaasecheck_elevation_grid', fileFormat: 'GeoJSON'});

/* ======================================================================
 * D. "THEN vs NOW" IMAGES for documented dumpsites
 *    Open each printed link, save the PNG into  data/images/sites/
 *    and add it to the site's "images" property in land_history.geojson
 * ==================================================================== */
var SITES = {
  'agbogbloshie': [-0.229, 5.551], 'old-fadama': [-0.217, 5.548], 'mallam': [-0.288, 5.577],
  'kwashieman': [-0.266, 5.586], 'lavender-hill': [-0.221, 5.531], 'oblogo': [-0.309, 5.553], 'kpone': [0.040, 5.700]
};
var thenImg = composite(2000), nowImg = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(aoi).filterDate('2024-11-01', '2026-03-31').filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20)).median();
Object.keys(SITES).forEach(function (id) {
  var box = ee.Geometry.Point(SITES[id]).buffer(800).bounds();
  print(id + ' THEN (Landsat ~2000):', thenImg.getThumbURL({region: box, dimensions: 512, bands: ['red', 'green', 'blue'], min: 0, max: 0.25, format: 'png'}));
  print(id + ' NOW (Sentinel-2 2025):', nowImg.getThumbURL({region: box, dimensions: 512, bands: ['B4', 'B3', 'B2'], min: 0, max: 2500, format: 'png'}));
});
