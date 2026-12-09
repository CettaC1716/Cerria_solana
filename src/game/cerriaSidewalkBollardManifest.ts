export interface SidewalkBollardEntry {
  id: string;
  tier: 1;
  district:
    | 'central_plaza'
    | 'glasshouse_cafe'
    | 'grand_casino'
    | 'central_park_edge'
    | 'inner_boulevard'
    | 'outer_ring'
    | 'residential'
    | 'beach_club'
    | 'se_beach';
  x: number;
  z: number;
  rotY: number;
}

/**
 * Uniformly spaced (~12.0m curb pitch, >= 10.9m minimum separation) Tier 1 sidewalk
 * bollard lights lining all urban sidewalks across Cerria City (Inner & Outer Tram Ring,
 * Central Plaza, Grand Casino, Tennis Club, all 4 Commercial Blocks, and SE Beachfront).
 * Audited clear of asphalt roads, zebra crosswalks, fire hydrants, traffic signals,
 * road signs, streetlamps, rental lot kiosks, Halte ramps, and building entrances.
 */
export const CITY_SIDEWALK_BOLLARD_LAMPS: readonly SidewalkBollardEntry[] = [
  { id: 'lamp_t1_sw_inner_e_center_1', tier: 1, district: 'central_park_edge', x: 61.72, z: -8.5, rotY: 0 },
  { id: 'lamp_t1_sw_inner_e_center_2', tier: 1, district: 'central_park_edge', x: 61.72, z: 8.5, rotY: 0 },
  { id: 'lamp_t1_sw_inner_nw_L_1', tier: 1, district: 'inner_boulevard', x: -61.72, z: -20.8, rotY: 0 },
  { id: 'lamp_t1_sw_inner_nw_L_2', tier: 1, district: 'inner_boulevard', x: -61.72, z: -32.48, rotY: 0 },
  { id: 'lamp_t1_sw_inner_nw_L_3', tier: 1, district: 'inner_boulevard', x: -58.72, z: -43.03, rotY: 0 },
  { id: 'lamp_t1_sw_inner_nw_L_4', tier: 1, district: 'inner_boulevard', x: -47.15, z: -43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_nw_L_5', tier: 1, district: 'inner_boulevard', x: -35.48, z: -43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_nw_L_6', tier: 1, district: 'inner_boulevard', x: -23.8, z: -43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_ne_L_1', tier: 1, district: 'inner_boulevard', x: 61.72, z: -20.8, rotY: 0 },
  { id: 'lamp_t1_sw_inner_ne_L_2', tier: 1, district: 'inner_boulevard', x: 59.09, z: -42.81, rotY: 0 },
  { id: 'lamp_t1_sw_inner_ne_L_3', tier: 1, district: 'inner_boulevard', x: 47.8, z: -43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_se_L_1', tier: 1, district: 'inner_boulevard', x: 47.8, z: 43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_se_L_2', tier: 1, district: 'inner_boulevard', x: 59.09, z: 42.81, rotY: 0 },
  { id: 'lamp_t1_sw_inner_sw_L_1', tier: 1, district: 'inner_boulevard', x: -61.72, z: 15.6, rotY: 0 },
  { id: 'lamp_t1_sw_inner_sw_L_2', tier: 1, district: 'inner_boulevard', x: -61.72, z: 29.13, rotY: 0 },
  { id: 'lamp_t1_sw_inner_sw_L_3', tier: 1, district: 'inner_boulevard', x: -59.93, z: 42.16, rotY: 0 },
  { id: 'lamp_t1_sw_inner_n_mid_w_1', tier: 1, district: 'inner_boulevard', x: -7.2, z: -43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_n_mid_e_1', tier: 1, district: 'inner_boulevard', x: 24.8, z: -43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_n_mid_e_2', tier: 1, district: 'inner_boulevard', x: 36.2, z: -43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_s_mid_w0_1', tier: 1, district: 'inner_boulevard', x: -25.8, z: 43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_s_mid_c_1', tier: 1, district: 'inner_boulevard', x: -5.85, z: 43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_s_mid_c_2', tier: 1, district: 'inner_boulevard', x: 13.2, z: 43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_s_mid_e_1', tier: 1, district: 'inner_boulevard', x: 24.8, z: 43.72, rotY: 0 },
  { id: 'lamp_t1_sw_inner_s_mid_e_2', tier: 1, district: 'inner_boulevard', x: 36.2, z: 43.72, rotY: 0 },
  { id: 'lamp_t1_sw_outer_e_center_1', tier: 1, district: 'outer_ring', x: 74.41, z: -9.2, rotY: 0 },
  { id: 'lamp_t1_sw_outer_ne_1', tier: 1, district: 'outer_ring', x: 66.99, z: -55.36, rotY: 0 },
  { id: 'lamp_t1_sw_outer_ne_2', tier: 1, district: 'outer_ring', x: 74.28, z: -45.76, rotY: 0 },
  { id: 'lamp_t1_sw_outer_ne_3', tier: 1, district: 'outer_ring', x: 74.41, z: -33.19, rotY: 0 },
  { id: 'lamp_t1_sw_outer_se_1', tier: 1, district: 'outer_ring', x: 74.28, z: 45.76, rotY: 0 },
  { id: 'lamp_t1_sw_outer_se_2', tier: 1, district: 'outer_ring', x: 66.99, z: 55.36, rotY: 0 },
  { id: 'lamp_t1_sw_outer_sw_1', tier: 1, district: 'outer_ring', x: -74.41, z: 44, rotY: 0 },
  { id: 'lamp_t1_sw_outer_sw_2', tier: 1, district: 'outer_ring', x: -66.99, z: 55.36, rotY: 0 },
  { id: 'lamp_t1_sw_plaza_sw_n_1', tier: 1, district: 'central_plaza', x: -74.38, z: -36.6, rotY: 0 },
  { id: 'lamp_t1_sw_plaza_sw_n_2', tier: 1, district: 'central_plaza', x: -74.38, z: -19.35, rotY: 0 },
  { id: 'lamp_t1_sw_plaza_sw_s_1', tier: 1, district: 'central_plaza', x: -74.38, z: 13.6, rotY: 0 },
  { id: 'lamp_t1_sw_plaza_sw_s_2', tier: 1, district: 'central_plaza', x: -74.38, z: 25.1, rotY: 0 },
  { id: 'lamp_t1_sw_casino_nw_connector_1', tier: 1, district: 'grand_casino', x: -73.39, z: -48.89, rotY: 0 },
  { id: 'lamp_t1_sw_casino_front_s_1', tier: 1, district: 'grand_casino', x: -76.68, z: -62.5, rotY: 0 },
  { id: 'lamp_t1_sw_casino_front_n_1', tier: 1, district: 'grand_casino', x: -76.68, z: -78.6, rotY: 0 },
  { id: 'lamp_t1_sw_tennis_e_1', tier: 1, district: 'outer_ring', x: -74.38, z: 64.5, rotY: 0 },
  { id: 'lamp_t1_sw_tennis_s_1', tier: 1, district: 'outer_ring', x: -103.2, z: 65.15, rotY: 0 },
  { id: 'lamp_t1_sw_tennis_s_2', tier: 1, district: 'outer_ring', x: -92, z: 65.15, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_z0_1', tier: 1, district: 'residential', x: -54.32, z: -103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_z0_2', tier: 1, district: 'residential', x: -42.16, z: -103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_z0_3', tier: 1, district: 'residential', x: -17.84, z: -103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_z0_4', tier: 1, district: 'residential', x: -5.68, z: -103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_z1_1', tier: 1, district: 'residential', x: -54.32, z: -56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_z1_2', tier: 1, district: 'residential', x: -42.16, z: -56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_z1_3', tier: 1, district: 'residential', x: -30, z: -56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_z1_4', tier: 1, district: 'residential', x: -17.84, z: -56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_x0_1', tier: 1, district: 'residential', x: -54.32, z: -91.82, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_x0_2', tier: 1, district: 'residential', x: -54.32, z: -68.21, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_x1_1', tier: 1, district: 'residential', x: -5.68, z: -91.82, rotY: 0 },
  { id: 'lamp_t1_sw_blk_nw_x1_2', tier: 1, district: 'residential', x: -5.68, z: -68.21, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_z0_1', tier: 1, district: 'residential', x: 5.68, z: -103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_z0_2', tier: 1, district: 'residential', x: 17.84, z: -103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_z0_3', tier: 1, district: 'residential', x: 42.16, z: -103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_z0_4', tier: 1, district: 'residential', x: 54.32, z: -103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_z1_1', tier: 1, district: 'residential', x: 17.84, z: -56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_z1_2', tier: 1, district: 'residential', x: 30, z: -56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_z1_3', tier: 1, district: 'residential', x: 42.16, z: -56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_x0_1', tier: 1, district: 'residential', x: 5.68, z: -91.82, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_x0_2', tier: 1, district: 'residential', x: 5.68, z: -68.21, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_x1_1', tier: 1, district: 'residential', x: 54.32, z: -91.82, rotY: 0 },
  { id: 'lamp_t1_sw_blk_ne_x1_2', tier: 1, district: 'residential', x: 54.32, z: -68.21, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_z0_1', tier: 1, district: 'residential', x: -42.16, z: 56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_z0_2', tier: 1, district: 'residential', x: -30, z: 56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_z0_3', tier: 1, district: 'residential', x: -17.84, z: 56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_z1_1', tier: 1, district: 'residential', x: -54.32, z: 103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_z1_2', tier: 1, district: 'residential', x: -42.16, z: 103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_z1_3', tier: 1, district: 'residential', x: -17.84, z: 103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_z1_4', tier: 1, district: 'residential', x: -5.68, z: 103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_x0_1', tier: 1, district: 'residential', x: -54.32, z: 68.21, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_x0_2', tier: 1, district: 'residential', x: -54.32, z: 80.02, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_x0_3', tier: 1, district: 'residential', x: -54.32, z: 91.82, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_x1_1', tier: 1, district: 'residential', x: -5.68, z: 68.21, rotY: 0 },
  { id: 'lamp_t1_sw_blk_sw_x1_2', tier: 1, district: 'residential', x: -5.68, z: 91.82, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_z0_1', tier: 1, district: 'residential', x: 17.84, z: 56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_z0_2', tier: 1, district: 'residential', x: 30, z: 56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_z0_3', tier: 1, district: 'residential', x: 42.16, z: 56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_z0_4', tier: 1, district: 'residential', x: 54.32, z: 56.41, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_z1_1', tier: 1, district: 'residential', x: 5.68, z: 103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_z1_2', tier: 1, district: 'residential', x: 17.84, z: 103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_z1_3', tier: 1, district: 'residential', x: 42.16, z: 103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_z1_4', tier: 1, district: 'residential', x: 54.32, z: 103.62, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_x0_1', tier: 1, district: 'residential', x: 5.68, z: 68.21, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_x0_2', tier: 1, district: 'residential', x: 5.68, z: 91.82, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_x1_1', tier: 1, district: 'residential', x: 54.32, z: 68.21, rotY: 0 },
  { id: 'lamp_t1_sw_blk_se_x1_2', tier: 1, district: 'residential', x: 54.32, z: 91.82, rotY: 0 },
  { id: 'lamp_t1_sw_se_fish_market_1', tier: 1, district: 'se_beach', x: 74.98, z: 76.25, rotY: 0 },
  { id: 'lamp_t1_sw_se_fish_market_2', tier: 1, district: 'se_beach', x: 74.98, z: 90.5, rotY: 0 },
];
