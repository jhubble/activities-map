# activities-map
Show activities from Strava (or others...) on a map

## Getting started

1. Install dependencies

    npm install

2. To use with Strava, set up a [Strava App](https://developers.strava.com/docs/getting-started/#account).  Note: recently Strava has required you to be a member to access the API

3. Copy the configuration from [https://www.strava.com/settings/api](https://www.strava.com/settings/api)

4. Copy `creds/creds.json.example` to `creds/creds.json`

5. Enter the Strava token `client_id` and `client_secret` in `creds/creds.json`

6. Start the app

    npm start

   Or, to start the app and open it in your browser automatically:

    npm run startpage

7. Open http://localhost:8080 in your browser (if not opened automatically).

8. On the first screen, select "Auth with Strava". This will bring you to Strava Auth.

9. After authenticating, you will get to form to select options and render map.

## Usage notes

The app will download activities to the cache directory. allActivities.json will have a list of all activities. Each individual activity will be saved with #.json, with the number being the Strava activity number. Removing the track from the cache will allow it to be redownloaded later.

If you have a large number of activities, you may need to run multiple times to build up the cache. (Srava has limits to API calls within 15 minutes, so you will need to wait about 15 minutes between runs.

You can also generate maps solely from cached data without hiting Strava.

`src/config.ts` has additional configuration parameters that can be modified.

## Viewing map

The kml file can be viewed directly in this app, using Open Street Map tiles or without a base map layer.  Other tile layers could be added in code.

The kml can also be imported to [Google my maps](https://www.google.com/mymaps).
Google allows a maximum of 2.5 MB for kml size. Hoewver, you can add multiple.
This allows you to browse google maps and see where you have gone, as well as click on a track to see the name and date.

Convex hulls may optionally be generated for your activities. This will identify the total area of interconnected activities chosen.

## Statistics

The statistics view summarizes activities for the time range as well as showing monthly and daily statistics. It also includes a section of items that only have gear matching certain values. (I use generic values as my default and have them hardcoded.)

## Background

I wanted to have a portable map available of where I've been. Some existing solutions helped, but I wanted to have something fully local.

[Strava heatmaps](https://support.strava.com/hc/en-us/articles/216918467-Personal-Heatmaps)
Strava requires a premium membership for heatmaps. There is no ability to export. 

[Jonathan O'Keeffe Multiple Ride Mapper](https://www.jonathanokeeffe.com/strava/map.php)
This is a great tool. I had used it to generate maps.
However, it had some trouble with kml export. I worked around it by copying the internal map structure and generating kml. However, it is also subject to API limits.

[CityStrides](https://citystrides.com) - encourages you to run every street. It provides a map of everywhere you have covered on foot. With the paid version, it will also generate "Territories" of every place you have been on foot.

[Wandrer](https://wandrer.earth) - tracks biking and walking everywhere. To store your entire history, you must be a paid member.
