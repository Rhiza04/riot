/*
  ESP32 DAPUR (KITCHEN) MONITORING DEVICE

  Hardware:
  - ESP32 WROOM
  - DHT22  : GPIO 27
  - MQ-2   : GPIO 34 (ADC1_CH6, analog output AO)
  - KY-026 : GPIO 35 (ADC1_CH7, analog output AO)

  Firebase:
  - FirebaseClient by Mobizt
  - No authentication (public database rules)
  - Upload interval: 5 minutes
  - Latest path  : /Dapur
  - History path : /DapurHistory/<YYYY-MM-DD_HH-MM-SS>
  - Timestamp in readable local time (UTC+8) and Unix milliseconds
*/

#define ENABLE_DATABASE

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <FirebaseClient.h>

#include <DHT.h>
#include <math.h>

#include <time.h>
#include <sys/time.h>

// =====================================================
// 1. WIFI CONFIGURATION
// =====================================================

#define WIFI_SSID       "rhiza"
#define WIFI_PASSWORD   "123456788"

// =====================================================
// 2. FIREBASE CONFIGURATION
// =====================================================

#define DATABASE_URL "https://rhiza-project-default-rtdb.asia-southeast1.firebasedatabase.app/"

// =====================================================
// 3. PIN CONFIGURATION
// =====================================================

#define DHT_PIN       27
#define DHT_TYPE      DHT22

// Use ADC1 pins (GPIO 32-39) because ADC2 cannot be used while Wi-Fi is active.
#define MQ2_PIN       34
#define KY026_PIN     35

// =====================================================
// 4. ADC & MQ-2 CALIBRATION CONFIGURATION
// =====================================================

const int ADC_RESOLUTION_BITS = 12;
const int ADC_MAX_VALUE       = 4095;
const int ADC_SAMPLES         = 10;

// MQ-2 calibration constants (LPG curve from Hanwei MQ-2 datasheet).
// Calibrate MQ2_R0_KOHM in clean air: R0 = Rs_clean_air / 9.83
const float MQ2_RL_KOHM       = 5.0f;    // Load resistor value on MQ-2 module (kOhm)
const float MQ2_R0_KOHM       = 10.0f;   // Sensor resistance in clean air (kOhm)
const float MQ2_CURVE_A       = 574.25f; // LPG curve multiplier
const float MQ2_CURVE_B       = -2.222f; // LPG curve exponent

// =====================================================
// 5. TIMING CONFIGURATION
// =====================================================

const unsigned long DHT_INTERVAL        = 2500;
const unsigned long MQ2_INTERVAL        = 2000;
const unsigned long KY026_INTERVAL      = 2000;

const unsigned long FIREBASE_INTERVAL   = 300000UL; // 5 minutes

const unsigned long WIFI_RETRY_INTERVAL = 10000;

// =====================================================
// 6. SENSOR OBJECTS
// =====================================================

DHT dht(DHT_PIN, DHT_TYPE);

// =====================================================
// 7. FIREBASE OBJECTS
// =====================================================

WiFiClientSecure sslClient;

AsyncClientClass aClient(sslClient);

NoAuth noAuth;

FirebaseApp app;

RealtimeDatabase Database;

bool firebaseInitialized = false;

// =====================================================
// 8. SENSOR VARIABLES
// =====================================================

float temperatureDHT = NAN;
float humidityDHT = NAN;
bool dhtValid = false;

int mq2Adc = 0;
float mq2Ppm = NAN;
bool mq2Valid = false;

int ky026Adc = 0;
bool ky026Valid = false;

// =====================================================
// 9. SENSOR TIMERS
// =====================================================

unsigned long lastDHTRead = 0;
unsigned long lastMQ2Read = 0;
unsigned long lastKY026Read = 0;

// =====================================================
// 10. FIREBASE TIMER
// =====================================================

unsigned long lastFirebaseUpload = 0;

// =====================================================
// 11. WIFI TIMER
// =====================================================

unsigned long lastWiFiAttempt = 0;

// =====================================================
// 12. FUNCTION DECLARATIONS
// =====================================================

void connectWiFi();

void initializeFirebase();

void maintainWiFi();

int readAverageADC(int pin);

float calculateMQ2PPM(int adcValue);

void readDHT22();

void readMQ2();

void readKY026();

void uploadToFirebase();

void firebaseCallback(AsyncResult &result);

// =====================================================
// SETUP
// =====================================================

void setup() {

  Serial.begin(115200);

  Serial.println();
  Serial.println("============================");
  Serial.println("   ESP32 DAPUR MONITOR");
  Serial.println("============================");

  Serial.println("INITIALIZING...");

  // -----------------------------------------------
  // ADC CONFIGURATION (MQ-2 & KY-026)
  // -----------------------------------------------

  analogReadResolution(ADC_RESOLUTION_BITS);
  analogSetPinAttenuation(MQ2_PIN, ADC_11db);
  analogSetPinAttenuation(KY026_PIN, ADC_11db);

  pinMode(MQ2_PIN, INPUT);
  pinMode(KY026_PIN, INPUT);

  Serial.println("MQ-2 READY");
  Serial.println("KY-026 READY");

  // -----------------------------------------------
  // DHT22
  // -----------------------------------------------

  dht.begin();

  Serial.println("DHT22 READY");

  // -----------------------------------------------
  // INITIAL SENSOR READ
  // -----------------------------------------------

  readDHT22();
  readMQ2();
  readKY026();

  // -----------------------------------------------
  // WIFI
  // -----------------------------------------------

  connectWiFi();

  // -----------------------------------------------
  // NTP TIME SYNCHRONIZATION
  // -----------------------------------------------

  configTime(8 * 3600, 0, "pool.ntp.org", "time.nist.gov");

  struct tm timeinfo;

  if (getLocalTime(&timeinfo, 10000)) {
    Serial.println("NTP TIME SYNCHRONIZED!");
  } else {
    Serial.println("NTP TIME SYNCHRONIZATION FAILED!");
  }

  // -----------------------------------------------
  // FIREBASE
  // -----------------------------------------------

  initializeFirebase();

  // Start the 5-minute interval from setup.
  lastFirebaseUpload = millis();

  Serial.println("SYSTEM READY");
}

// =====================================================
// LOOP
// =====================================================

void loop() {

  // Maintain Firebase background tasks.
  app.loop();

  // Maintain Wi-Fi connection.
  maintainWiFi();

  unsigned long currentMillis = millis();

  // -----------------------------------------------
  // DHT22 READING
  // -----------------------------------------------

  if (currentMillis - lastDHTRead >= DHT_INTERVAL) {

    lastDHTRead = currentMillis;

    readDHT22();
  }

  // -----------------------------------------------
  // MQ-2 READING
  // -----------------------------------------------

  if (currentMillis - lastMQ2Read >= MQ2_INTERVAL) {

    lastMQ2Read = currentMillis;

    readMQ2();
  }

  // -----------------------------------------------
  // KY-026 READING
  // -----------------------------------------------

  if (currentMillis - lastKY026Read >= KY026_INTERVAL) {

    lastKY026Read = currentMillis;

    readKY026();
  }

  // -----------------------------------------------
  // FIREBASE UPLOAD
  // -----------------------------------------------

  if (currentMillis - lastFirebaseUpload >=
      FIREBASE_INTERVAL) {

    if (WiFi.status() == WL_CONNECTED &&
        app.ready()) {

      lastFirebaseUpload = currentMillis;

      uploadToFirebase();
    }
  }
}

// =====================================================
// WIFI CONNECTION
// =====================================================

void connectWiFi() {

  Serial.println();
  Serial.println("CONNECTING TO WIFI...");

  WiFi.mode(WIFI_STA);

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  while (WiFi.status() != WL_CONNECTED) {

    Serial.print(".");

    delay(300);
  }

  Serial.println();

  Serial.println("WIFI CONNECTED!");

  Serial.print("IP ADDRESS: ");

  Serial.println(WiFi.localIP());
}

// =====================================================
// WIFI RECONNECTION
// =====================================================

void maintainWiFi() {

  if (WiFi.status() == WL_CONNECTED) {
    return;
  }

  if (millis() - lastWiFiAttempt >=
      WIFI_RETRY_INTERVAL) {

    lastWiFiAttempt = millis();

    Serial.println("WIFI DISCONNECTED!");

    Serial.println("RECONNECTING...");

    WiFi.reconnect();
  }
}

// =====================================================
// FIREBASE INITIALIZATION
// =====================================================

void initializeFirebase() {

  Serial.println();
  Serial.println("INITIALIZING FIREBASE...");

  Serial.print("Firebase Client Version: ");

  Serial.println(FIREBASE_CLIENT_VERSION);

  // Skip certificate verification.
  // Suitable for testing, but use certificate
  // verification in a production deployment.

  sslClient.setInsecure();

  // Configure timeout for ESP32 Core 3.x.
  sslClient.setConnectionTimeout(10000);

  sslClient.setHandshakeTimeout(15);

  // Initialize unauthenticated Firebase access.
  initializeApp(
    aClient,
    app,
    getAuth(noAuth)
  );

  // Bind Firebase Realtime Database.
  app.getApp<RealtimeDatabase>(Database);

  Database.url(DATABASE_URL);

  firebaseInitialized = true;

  Serial.println("FIREBASE INITIALIZED");
}

// =====================================================
// ANALOG HELPER
// =====================================================

int readAverageADC(int pin) {

  long sum = 0;

  for (int i = 0; i < ADC_SAMPLES; i++) {
    sum += analogRead(pin);
  }

  return (int)(sum / ADC_SAMPLES);
}

// =====================================================
// MQ-2 PPM CALCULATION
// =====================================================

float calculateMQ2PPM(int adcValue) {

  if (adcValue <= 0) {
    return 0.0f;
  }

  int clampedAdc = (adcValue >= ADC_MAX_VALUE)
                     ? (ADC_MAX_VALUE - 1)
                     : adcValue;

  float rs = MQ2_RL_KOHM *
             (float)(ADC_MAX_VALUE - clampedAdc) /
             (float)clampedAdc;

  float ratio = rs / MQ2_R0_KOHM;

  if (ratio <= 0.0f) {
    return NAN;
  }

  float ppm = MQ2_CURVE_A * powf(ratio, MQ2_CURVE_B);

  if (isnan(ppm) || isinf(ppm) || ppm < 0.0f) {
    return NAN;
  }

  return ppm;
}

// =====================================================
// DHT22 READING
// =====================================================

void readDHT22() {

  float newTemperature = dht.readTemperature();

  float newHumidity = dht.readHumidity();

  if (isnan(newTemperature) || isnan(newHumidity)) {

    dhtValid = false;

    Serial.println("DHT22 ERROR!");

  } else {

    temperatureDHT = newTemperature;

    humidityDHT = newHumidity;

    dhtValid = true;

    Serial.println("DHT22:");

    Serial.print("Temperature: ");

    Serial.print(temperatureDHT, 2);

    Serial.println(" C");

    Serial.print("Humidity: ");

    Serial.print(humidityDHT, 2);

    Serial.println(" %");
  }
}

// =====================================================
// MQ-2 READING
// =====================================================

void readMQ2() {

  int newAdc = readAverageADC(MQ2_PIN);

  if (newAdc < 0 || newAdc > ADC_MAX_VALUE) {

    mq2Valid = false;

    Serial.println("MQ-2 ERROR!");

    return;
  }

  float newPpm = calculateMQ2PPM(newAdc);

  if (isnan(newPpm) || isinf(newPpm)) {

    mq2Valid = false;

    Serial.println("MQ-2 ERROR!");

  } else {

    mq2Adc = newAdc;

    mq2Ppm = newPpm;

    mq2Valid = true;

    Serial.println("MQ-2:");

    Serial.print("ADC: ");

    Serial.println(mq2Adc);

    Serial.print("PPM: ");

    Serial.println(mq2Ppm, 2);
  }
}

// =====================================================
// KY-026 READING
// =====================================================

void readKY026() {

  int newAdc = readAverageADC(KY026_PIN);

  if (newAdc < 0 || newAdc > ADC_MAX_VALUE) {

    ky026Valid = false;

    Serial.println("KY-026 ERROR!");

  } else {

    ky026Adc = newAdc;

    ky026Valid = true;

    Serial.println("KY-026:");

    Serial.print("ADC: ");

    Serial.println(ky026Adc);
  }
}

// =====================================================
// FIREBASE UPLOAD
// =====================================================

void uploadToFirebase() {

  if (!firebaseInitialized || !app.ready()) {

    Serial.println("FIREBASE NOT READY!");

    return;
  }

  if (WiFi.status() != WL_CONNECTED) {

    Serial.println("WIFI NOT CONNECTED!");

    return;
  }

  Serial.println();

  Serial.println("============================");

  Serial.println("FIREBASE UPLOAD");

  Serial.println("============================");

  // -----------------------------------------------
  // GENERATE SHARED TIMESTAMPS
  // -----------------------------------------------

  struct timeval tv;

  if (gettimeofday(&tv, nullptr) != 0 || tv.tv_sec < 1700000000) {
    Serial.println("INVALID SYSTEM TIME!");
    return;
  }

  // Unix timestamp in milliseconds
  uint64_t timestampUnixMs =
      ((uint64_t)tv.tv_sec * 1000ULL) +
      (tv.tv_usec / 1000);

  // Convert to local time (UTC+8)
  struct tm timeinfo;
  localtime_r(&tv.tv_sec, &timeinfo);

  // Human-readable timestamp
  char timestampBuffer[40];

  strftime(
    timestampBuffer,
    sizeof(timestampBuffer),
    "%Y-%m-%d %H:%M:%S",
    &timeinfo
  );

  char timestampReadable[50];

  snprintf(
    timestampReadable,
    sizeof(timestampReadable),
    "%s.%03ld +08:00",
    timestampBuffer,
    (long)(tv.tv_usec / 1000)
  );

  // Firebase JSON writer
  JsonWriter writer;

  // History key: YYYY-MM-DD_HH-MM-SS
  char historyKey[30];

  strftime(
    historyKey,
    sizeof(historyKey),
    "%Y-%m-%d_%H-%M-%S",
    &timeinfo
  );

  Serial.print("Unix Timestamp: ");
  Serial.println((unsigned long long)timestampUnixMs);

  Serial.print("Readable Timestamp: ");
  Serial.println(timestampReadable);

  // -----------------------------------------------
  // DHT22 JSON
  // -----------------------------------------------

  object_t dhtStatus;
  object_t dhtTemperature;
  object_t dhtHumidity;

  object_t dhtJSON;

  writer.create(
    dhtStatus,
    "Status",
    string_t(dhtValid ? "OK" : "ERROR")
  );

  if (dhtValid) {

    writer.create(
      dhtTemperature,
      "Temperature",
      number_t(temperatureDHT, 2)
    );

    writer.create(
      dhtHumidity,
      "Humidity",
      number_t(humidityDHT, 2)
    );

    writer.join(
      dhtJSON,
      3,
      dhtTemperature,
      dhtHumidity,
      dhtStatus
    );

  } else {

    writer.join(
      dhtJSON,
      1,
      dhtStatus
    );
  }

  // -----------------------------------------------
  // KY-026 JSON
  // -----------------------------------------------

  object_t ky026Status;
  object_t ky026AdcObj;

  object_t ky026JSON;

  writer.create(
    ky026Status,
    "Status",
    string_t(ky026Valid ? "OK" : "ERROR")
  );

  if (ky026Valid) {

    writer.create(
      ky026AdcObj,
      "ADC",
      ky026Adc
    );

    writer.join(
      ky026JSON,
      2,
      ky026AdcObj,
      ky026Status
    );

  } else {

    writer.join(
      ky026JSON,
      1,
      ky026Status
    );
  }

  // -----------------------------------------------
  // MQ-2 JSON
  // -----------------------------------------------

  object_t mq2Status;
  object_t mq2PpmObj;
  object_t mq2AdcObj;

  object_t mq2JSON;

  writer.create(
    mq2Status,
    "Status",
    string_t(mq2Valid ? "OK" : "ERROR")
  );

  if (mq2Valid) {

    writer.create(
      mq2PpmObj,
      "PPM",
      number_t(mq2Ppm, 2)
    );

    writer.create(
      mq2AdcObj,
      "ADC",
      mq2Adc
    );

    writer.join(
      mq2JSON,
      3,
      mq2PpmObj,
      mq2AdcObj,
      mq2Status
    );

  } else {

    writer.join(
      mq2JSON,
      1,
      mq2Status
    );
  }

  // -----------------------------------------------
  // COMBINE SENSOR DATA AND TIMESTAMPS
  // -----------------------------------------------

  object_t dhtNode;
  object_t ky026Node;
  object_t mq2Node;

  object_t unixTimestampNode;
  object_t readableTimestampNode;

  object_t finalJSON;

  // Sensor nodes
  writer.create(dhtNode, "DHT22", dhtJSON);
  writer.create(ky026Node, "KY-026", ky026JSON);
  writer.create(mq2Node, "MQ-2", mq2JSON);

  // Shared timestamp nodes
  writer.create(
    unixTimestampNode,
    "TimestampUnixMs",
    number_t((double)timestampUnixMs, 0)
  );

  writer.create(
    readableTimestampNode,
    "TimestampReadable",
    string_t(timestampReadable)
  );

  // Combine everything into one JSON object
  writer.join(
    finalJSON,
    5,
    unixTimestampNode,
    readableTimestampNode,
    dhtNode,
    ky026Node,
    mq2Node
  );

  // -----------------------------------------------
  // UPDATE LATEST DAPUR DATA
  // -----------------------------------------------

  Serial.println("Updating latest dapur data...");

  Database.set<object_t>(
    aClient,
    "/Dapur",
    finalJSON,
    firebaseCallback,
    "dapurUpload"
  );

  // -----------------------------------------------
  // SAVE HISTORICAL DAPUR DATA
  // -----------------------------------------------

  Serial.println("Saving historical dapur data...");

  String historyPath =
      "/DapurHistory/" + String(historyKey);

  Database.set<object_t>(
    aClient,
    historyPath,
    finalJSON,
    firebaseCallback,
    "dapurHistoryUpload"
  );

  Serial.print("History path: ");
  Serial.println(historyPath);
}

// =====================================================
// FIREBASE CALLBACK
// =====================================================

void firebaseCallback(AsyncResult &result) {

  if (result.isError()) {

    Serial.println();

    Serial.println("FIREBASE UPLOAD FAILED!");

    Serial.print("Error: ");

    Serial.println(result.error().message());

    Serial.print("Error code: ");

    Serial.println(result.error().code());
  }

  if (result.isEvent()) {

    Serial.print("Firebase event: ");

    Serial.println(result.eventLog().message());
  }

  if (result.isDebug()) {

    Serial.print("Firebase debug: ");

    Serial.println(result.debug());
  }

  if (result.available()) {

    Serial.println();

    Serial.println("FIREBASE RESPONSE:");

    Serial.println(result.c_str());

    Serial.println("UPLOAD RESPONSE RECEIVED");
  }
}
