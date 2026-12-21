<?php

defined('BASEPATH') OR exit('No direct script access allowed');

class DemoIndustry
{
    public static function stories()
    {
        return [
            'pest' => ['customer'=>'Cedar Grove Residency', 'lead'=>'Maple Court Society', 'area'=>'Cedar Grove Residency, Navi Mumbai', 'slug'=>'cedar-grove', 'request'=>'Rodent activity reported near the basement waste room.', 'work'=>'Inspect the basement, check bait stations, and log signs of activity.'],
            'water' => ['customer'=>'Silverbrook Residency', 'lead'=>'Fernwood Apartments', 'area'=>'Silverbrook Residency, Thane', 'slug'=>'silverbrook', 'request'=>'The kitchen RO unit has low flow after several months of use.', 'work'=>'Check water pressure and replace the sediment filter at the kitchen RO unit.'],
            'lift' => ['customer'=>'Harbor View Towers', 'lead'=>'Meridian Business Centre', 'area'=>'Harbor View Towers, Navi Mumbai', 'slug'=>'harbor-view', 'request'=>'The lobby lift doors intermittently hesitate when closing.', 'work'=>'Inspect the lobby lift door rollers and record the technician’s findings.'],
            'routine' => ['customer'=>'Willow Park Learning Centre', 'lead'=>'Oakfield Design Studio', 'area'=>'Willow Park Learning Centre, Pune', 'slug'=>'willow-park', 'request'=>'Two office workstations overheat during afternoon classes.', 'work'=>'Inspect the workstation fans, clean the vents, and record temperatures.'],
            'ac' => ['customer'=>'Juniper Heights', 'lead'=>'Banyan Court', 'area'=>'Juniper Heights, Thane', 'slug'=>'juniper-heights', 'request'=>'The living-room split AC takes longer than usual to cool.', 'work'=>'Check airflow, clean the filters and record the cooling performance.'],
            'generator' => ['customer'=>'Cypress Logistics Park', 'lead'=>'Westfield Cold Storage', 'area'=>'Cypress Logistics Park, Pune', 'slug'=>'cypress-logistics', 'request'=>'The standby generator needs its quarterly service.', 'work'=>'Review the service log and record battery, oil and filter inspection results.'],
        ];
    }

    public static function profiles()
    {
        $profiles = [
            'pest' => ['label'=>'Pest Control', 'products'=>['3011','3012'], 'plans'=>['4009','4010','4011'], 'services'=>['4506','4507','4508'], 'plan'=>'General Pest Management', 'renewal'=>'4010', 'visits'=>6, 'item'=>'Rodent monitoring trap', 'code'=>'RMT15', 'description'=>'Reusable trap for pest control visits', 'cost'=>'250', 'price'=>'350'],
            'water' => ['label'=>'Water Purifier', 'products'=>['3013'], 'plans'=>['4012'], 'services'=>['4509'], 'plan'=>'Water Purifier Filter Care', 'renewal'=>'4012', 'visits'=>3, 'item'=>'RO sediment filter', 'code'=>'ROF15', 'description'=>'Replacement sediment filter for purifier service', 'cost'=>'280', 'price'=>'450'],
            'lift' => ['label'=>'Lift Maintenance', 'products'=>['3014','3015'], 'plans'=>['4013'], 'services'=>['4510'], 'plan'=>'Lift Preventive Maintenance', 'renewal'=>'4013', 'visits'=>4, 'item'=>'Lift door roller', 'code'=>'LDR15', 'description'=>'Replacement roller for lift door maintenance', 'cost'=>'600', 'price'=>'900'],
            'routine' => ['label'=>'Routine Maintenance', 'products'=>['3016'], 'plans'=>['4014'], 'services'=>['4511'], 'plan'=>'Office Computer Maintenance', 'renewal'=>'4014', 'visits'=>4, 'item'=>'Desktop cooling fan', 'code'=>'DCF15', 'description'=>'Replacement fan for office computers', 'cost'=>'350', 'price'=>'550'],
            'ac' => ['label'=>'AC Sales & Service', 'products'=>['3017','3018'], 'plans'=>['4015','4016'], 'services'=>['4512'], 'plan'=>'Split AC Comprehensive AMC', 'renewal'=>'4015', 'visits'=>4, 'item'=>'AC air filter', 'code'=>'ACF15', 'description'=>'Replacement filter for a split AC indoor unit', 'cost'=>'350', 'price'=>'550'],
            'generator' => ['label'=>'Generator Sales & Service', 'products'=>['3019','3020'], 'plans'=>['4018','4019'], 'services'=>['4513'], 'plan'=>'Standby Generator Comprehensive AMC', 'renewal'=>'4018', 'visits'=>4, 'item'=>'Generator oil filter', 'code'=>'GOF15', 'description'=>'Oil filter for the standby generator service kit', 'cost'=>'650', 'price'=>'900'],
        ];
        $profiles['water']['plans'][] = '4017';
        $profiles['water']['visits'] = 4;
        $profiles['pest']['visits'] = 4;
        $terms = [
            'pest' => ['Four planned inspections and routine treatment. Structural repairs are quoted separately.', 'One basement inspection and targeted rodent treatment. Follow-up visits are quoted separately.'],
            'water' => ['Four service visits and one scheduled carbon filter replacement. RO membrane replacement is quoted separately.', 'One visit to replace the sediment filter and check water flow. RO membrane and carbon filter are separate.'],
            'lift' => ['Four planned inspections and routine lubrication. Replacement parts and major repairs are quoted separately.', 'One inspection of the lift door rollers and sensor. Replacement parts are quoted separately.'],
            'routine' => ['Four desktop maintenance visits, including cleaning and health checks. Replacement hardware is quoted separately.', 'One workstation health check and internal cleaning. Replacement hardware is quoted separately.'],
            'ac' => ['Four preventive visits. Includes covered electrical components and one eligible refrigerant refill. Compressor, relocation and installation are excluded.', 'One indoor and outdoor unit cleaning. Refrigerant refill and replacement parts are separate.'],
            'generator' => ['Four preventive visits including scheduled oil and filter changes. Fuel, major overhaul and alternator replacement are excluded.', 'One preventive service inspection. Oil, filters and replacement parts are quoted separately.'],
        ];
        $products = [
            'water'=>['Aqua RO Water Purifier','RO-AQ','Aqua','9500','8500'],
            'lift'=>['Lift Door Safety Sensor','LIFT-S','Demo Lift Supplies','3100','2850'],
            'routine'=>['Office Desktop Workstation','IT-WS','Demo IT Supplies','32000','29500'],
            'ac'=>['Arcticair 1-ton split AC','AA-12INV','Arcticair','31900','29900'],
            'generator'=>['Cypress Power 25 kVA generator','CP-25D','Cypress Power','295000','279000'],
        ];
        $ots = ['pest'=>'Rodent Control Visit','water'=>'RO Filter Replacement Visit','lift'=>'Lift Door Inspection Visit','routine'=>'Desktop Health Check Visit','ac'=>'Split AC Deep Cleaning','generator'=>'Generator Preventive Inspection'];
        foreach (self::stories() as $key => $story) {
            $profiles[$key] += $story;
            $profiles[$key]['amc_terms'] = $terms[$key][0];
            $profiles[$key]['ots_terms'] = $terms[$key][1];
            $profiles[$key]['ots_name'] = $ots[$key];
            $profiles[$key]['product'] = $products[$key] ?? null;
        }
        return $profiles;
    }

    public static function amcTerms($id)
    {
        $limited = [
            '4016'=>'Four inspections and routine cleaning. Parts and refrigerant refill are separate add-ons.',
            '4017'=>'Four maintenance visits. Carbon filter, RO membrane and other replacement parts are charged separately.',
            '4019'=>'Four routine inspections. Oil, filters, fuel and parts are quoted separately.',
        ];
        if (isset($limited[$id])) { return $limited[$id]; }
        foreach (self::profiles() as $profile) {
            if ($profile['plans'][0] === $id) { return $profile['amc_terms']; }
        }
        return null;
    }

    public static function current()
    {
        return self::profiles()[$_SESSION['demo_industry'] ?? ''] ?? null;
    }

    public static function catalogue($table, $rows)
    {
        $profile = self::current();
        $tables = [
            'products'=>['products','pm_id'], 'amc_services'=>['plans','amc_id'],
            'ots_services'=>['services','ots_id'], 'inventory_items'=>['products','item_id'],
        ];
        if (!$profile || !isset($tables[$table])) { return $rows; }
        list($group, $field) = $tables[$table];
        return array_values(array_filter($rows, function ($row) use ($profile, $table, $group, $field) {
            $id = $row[$field];
            if ($table === 'inventory_items') { $id = (string) ((int) $id + 1800); }
            return in_array($id, $profile[$group], true);
        }));
    }
}
