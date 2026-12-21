import { WorkflowError } from "@/lib/workflow/errors";

export type PlotGeometry =
  | { type: "Point"; coordinates: [number, number] }
  | { type: "Polygon"; coordinates: [number, number][][] };

function position(value: unknown): [number, number] {
  if (!Array.isArray(value) || typeof value[0] !== "number" || typeof value[1] !== "number") {
    throw new WorkflowError("Each coordinate must be a [longitude, latitude] pair.");
  }
  const [longitude, latitude] = value;
  if (Math.abs(longitude) > 180 || Math.abs(latitude) > 90) {
    throw new WorkflowError(`Coordinate ${longitude}, ${latitude} is outside the valid range. GeoJSON puts longitude first.`);
  }
  return [longitude, latitude];
}

function ring(value: unknown): [number, number][] {
  if (!Array.isArray(value) || value.length < 4) {
    throw new WorkflowError("A polygon needs at least three corners, with the first repeated at the end.");
  }
  const positions = value.map(position);
  const first = positions[0];
  const last = positions[positions.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    throw new WorkflowError("The polygon is not closed. Its last coordinate must equal its first.");
  }
  if (new Set(positions.map((item) => item.join(","))).size < 3) {
    throw new WorkflowError("The polygon needs at least three different corners.");
  }
  return positions;
}

/** Accepts a geometry, a Feature, or a FeatureCollection holding one feature. One record is one plot. */
export function parsePlotGeometry(source: string): PlotGeometry {
  let value: any;
  try {
    value = JSON.parse(source);
  } catch {
    throw new WorkflowError("The plot location is not valid GeoJSON.");
  }

  if (value?.type === "FeatureCollection") {
    if (!Array.isArray(value.features) || value.features.length !== 1) {
      throw new WorkflowError("Add one plot at a time. This GeoJSON does not contain exactly one feature.");
    }
    value = value.features[0];
  }
  if (value?.type === "Feature") {
    value = value.geometry;
  }

  if (value?.type === "Point") {
    return { type: "Point", coordinates: position(value.coordinates) };
  }
  if (value?.type === "Polygon" && Array.isArray(value.coordinates) && value.coordinates.length > 0) {
    return { type: "Polygon", coordinates: value.coordinates.map(ring) };
  }
  throw new WorkflowError("The plot location must be a GeoJSON Point or Polygon.");
}
