package com.aerosaga.model;

import com.aerosaga.model.MissionModels.*;

/** Synthetic city-wide launch sites and bounded, straight-line simulated routes. */
public final class FlightGeometry {
    private FlightGeometry() {}
    private static final double EARTH_RADIUS = 6371008.8;
    private static final double[][] HOMES = {
        {78.528939, 17.364989},
        {78.329539, 17.423609},
        {78.421330, 17.326773},
        {78.372511, 17.386828},
        {78.498252, 17.392027},
        {78.542651, 17.356464},
        {78.454146, 17.439253},
        {78.414954, 17.386353},
        {78.548877, 17.440852},
        {78.337744, 17.477018},
        {78.523936, 17.543632},
        {78.437864, 17.457169},
        {78.544374, 17.378493},
        {78.412936, 17.469491},
        {78.492754, 17.541050},
        {78.509591, 17.496032},
        {78.484656, 17.441109},
        {78.414529, 17.353829},
        {78.567435, 17.341822},
        {78.505293, 17.354838},
        {78.477833, 17.544071},
        {78.533508, 17.408137},
        {78.458913, 17.361109},
        {78.465395, 17.318631},
        {78.460341, 17.537904},
        {78.453850, 17.506296},
        {78.336716, 17.395324},
        {78.361330, 17.488072},
        {78.594974, 17.458964},
        {78.508208, 17.537623},
        {78.503658, 17.339925},
        {78.526300, 17.328248},
        {78.430688, 17.472910},
        {78.535763, 17.471919},
        {78.478705, 17.495007},
        {78.604561, 17.470159},
        {78.586867, 17.376793},
        {78.388040, 17.448174},
        {78.473070, 17.345060},
        {78.464195, 17.522466},
        {78.611537, 17.489608},
        {78.521716, 17.417026},
        {78.432832, 17.534660},
        {78.472250, 17.383522},
        {78.543563, 17.340104},
        {78.505186, 17.457929},
        {78.403393, 17.332115},
        {78.449032, 17.425943},
        {78.363661, 17.451406},
        {78.486658, 17.527567},
        {78.550977, 17.495281},
        {78.530688, 17.494324},
        {78.413488, 17.455219},
        {78.566396, 17.392396},
        {78.474757, 17.414533},
        {78.503951, 17.324987},
        {78.627929, 17.408486},
        {78.477407, 17.474756},
        {78.566467, 17.521060},
        {78.432299, 17.370885},
        {78.431349, 17.507655},
        {78.397409, 17.355606},
        {78.459044, 17.415438},
        {78.395144, 17.498237},
        {78.421366, 17.545625},
        {78.374982, 17.513136},
        {78.428475, 17.441779},
        {78.442707, 17.408567},
        {78.427048, 17.398401},
        {78.338153, 17.438274},
        {78.352884, 17.474377},
        {78.569750, 17.425583},
        {78.392595, 17.422937},
        {78.552027, 17.400262},
        {78.610764, 17.425142},
        {78.585337, 17.488229},
        {78.460557, 17.452068},
        {78.623207, 17.438324},
        {78.568923, 17.485910},
        {78.595030, 17.347558},
        {78.365880, 17.434603},
        {78.519860, 17.350362},
        {78.496530, 17.472203},
        {78.413096, 17.512403},
        {78.580785, 17.401145},
        {78.392266, 17.376353},
        {78.527896, 17.450221},
        {78.399993, 17.519362},
        {78.584733, 17.516266},
        {78.395963, 17.404862},
        {78.361847, 17.409370},
        {78.598238, 17.510344},
        {78.623168, 17.471844},
        {78.533569, 17.508067},
        {78.379871, 17.349726},
        {78.630387, 17.458287},
        {78.445795, 17.388065},
        {78.617403, 17.382226},
        {78.635236, 17.424080},
        {78.410268, 17.535675}
    };
    public static FlightPlan defaultPlan(int slot) {
        double[] home = HOMES[Math.floorMod(slot, HOMES.length)];
        return new FlightPlan(home[0], home[1], null, null);
    }
    public static boolean withinCity(Double lon, Double lat) {
        return lon != null && lat != null && Double.isFinite(lon) && Double.isFinite(lat)
            && lon >= 78.30 && lon <= 78.66 && lat >= 17.29 && lat <= 17.57;
    }
    public static double distanceMeters(double lon1,double lat1,double lon2,double lat2) {
        double dLat=Math.toRadians(lat2-lat1),dLon=Math.toRadians(lon2-lon1);
        double a=Math.pow(Math.sin(dLat/2),2)+Math.cos(Math.toRadians(lat1))*Math.cos(Math.toRadians(lat2))*Math.pow(Math.sin(dLon/2),2);
        return 2*EARTH_RADIUS*Math.asin(Math.min(1,Math.sqrt(a)));
    }
    public static boolean custom(FlightPlan p) { return p != null && p.dropLongitude()!=null && p.dropLatitude()!=null; }
    public static void validate(FlightPlan p) {
        if(p==null)return;
        if(!withinCity(p.homeLongitude(),p.homeLatitude()))throw new IllegalArgumentException("Launch point must be inside the Hyderabad simulation area");
        if(p.dropLongitude()==null && p.dropLatitude()==null)return;
        if(!withinCity(p.dropLongitude(),p.dropLatitude()))throw new IllegalArgumentException("Drop point must be inside the Hyderabad simulation area");
        if(distanceMeters(p.homeLongitude(),p.homeLatitude(),p.dropLongitude(),p.dropLatitude())<50)
            throw new IllegalArgumentException("Drop point must be at least 50 metres from the launch point");
    }
    public static long travelMillis(MissionSpec spec) {
        FlightPlan p=spec.flightPlan();
        if(!custom(p))return spec.secondsPerStep()*1000L;
        // Whole seconds, ~60 km/h; never exceeds 60 or falls below 40 for validated routes.
        return Math.max(1L,(long)Math.ceil(distanceMeters(p.homeLongitude(),p.homeLatitude(),p.dropLongitude(),p.dropLatitude())/ (60.0/3.6)))*1000L;
    }
}
