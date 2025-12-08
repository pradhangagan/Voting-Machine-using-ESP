#include <ESP8266WiFi.h>
#include <FirebaseESP8266.h>
#include <SoftwareSerial.h>
#include <Adafruit_Fingerprint.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

// ---------------- WiFi Credentials -------------------
const char* ssid = "gagan"; 
const char* password = "1234567890"; 

// ---------------- Firebase Configuration ----------------
#define FIREBASE_HOST "voting-machine-60e46-default-rtdb.firebaseio.com"
#define FIREBASE_AUTH "AIzaSyArs1xlaTs5ddosnw1KukglkzUyzVVpR1g" 

FirebaseData firebaseData;
FirebaseConfig config;
FirebaseAuth auth;

// ---------------- Fingerprint Sensor ----------------
// D5 (GPIO 14) is RX, D6 (GPIO 12) is TX.
SoftwareSerial fingerSerial(D5, D6); 
Adafruit_Fingerprint finger(&fingerSerial);

// ---------------- LCD ----------------
LiquidCrystal_I2C lcd(0x27, 16, 2); 

// ---------------- Voting Setup ----------------
// Buttons: D3=GPIO0, D7=GPIO13, D4=GPIO2.
const int buttons[3] = {0, 13, 2};  
int votes[3] = {0};
int totalVoters = 0;
unsigned long lastPress[3] = {0};
const unsigned long debounceDelay = 200; 
bool votingClosed = false;

// ---------------- Buzzer Pin ----------------
const int BUZZER = 16;    // GPIO 16 (D0)

int currentVoterID = -1;
bool voterAuthenticated = false;
const unsigned long VOTE_TIMEOUT_MS = 10000; 

// ---------------- Function Prototypes ----------------
void sendToLCD(String line1, String line2);
int getFingerprintID();
int getTotalVotes();
void updateVoteDisplay();
void sendVoteConfirmation(int idx);
void waitForVote();
void playMelodySuccess(); // Renamed success function
void buzzDenial();

// ---------------- LCD Helper ----------------
void sendToLCD(String line1, String line2) {
  lcd.clear();
  lcd.setCursor(0,0);
  lcd.print(line1);
  lcd.setCursor(0,1);
  lcd.print(line2);
}

// ---------------- Buzzer Helpers ----------------

// Success Melody (Renamed and Implemented)
void playMelodySuccess() {
  int melody[] = {523, 659, 784}; // C5, E5, G5 (Ascending)
  int noteDuration = 100; // milliseconds

  for (int thisNote = 0; thisNote < 3; thisNote++) {
    tone(BUZZER, melody[thisNote], noteDuration);
    delay(noteDuration + 50); // Small delay between notes
  }

  noTone(BUZZER);
  digitalWrite(BUZZER, LOW);
}

// Denial Buzz (Single tone for failure)
void buzzDenial() {
  // Single, low tone for denial
  tone(BUZZER, 500, 300); 
  delay(350); 
  noTone(BUZZER);
  digitalWrite(BUZZER, LOW);
}

// ---------------- Setup ----------------
void setup() {
  Serial.begin(9600);
  delay(500);

  // Initialize Buzzer Pin
  pinMode(BUZZER, OUTPUT);
  digitalWrite(BUZZER, LOW);

  // Initialize LCD
  lcd.init();
  lcd.backlight();
  sendToLCD("System Booting", "Please Wait...");

  // Button setup (using INPUT_PULLUP)
  for(int i=0; i<3; i++) {
    pinMode(buttons[i], INPUT_PULLUP);
  }

  // Connect WiFi
  WiFi.begin(ssid, password);
  sendToLCD("Connecting WiFi", "");
  unsigned long startWiFi = millis();
  while(WiFi.status() != WL_CONNECTED && millis() - startWiFi < 15000){
    delay(200);
  }

  if(WiFi.status() == WL_CONNECTED){
    sendToLCD("WiFi Connected!", WiFi.localIP().toString());
    delay(1000);
  } else {
    sendToLCD("WiFi Failed!", "Check Credentials");
    buzzDenial(); 
    delay(2000);
  }

  // Firebase setup
  config.host = FIREBASE_HOST;
  config.signer.tokens.legacy_token = FIREBASE_AUTH; 
  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);
  
  // Load initial data
  if(Firebase.getInt(firebaseData, "/totalVoters")){
    totalVoters = firebaseData.intData();
  }
  for(int i=0; i<3; i++){
    String path = "/votes/candidate" + String(i+1);
    if(Firebase.getInt(firebaseData, path)){
      votes[i] = firebaseData.intData();
    }
  }

  // Fingerprint sensor setup
  finger.begin(57600);
  delay(100);
  if(finger.verifyPassword()){
    sendToLCD("FP Sensor OK", "Database Size: " + String(finger.templateCount));
    delay(1000);
  } else {
    sendToLCD("FP Sensor Fail", "Check Wiring (D5/D6)"); 
    buzzDenial();
  }

  updateVoteDisplay();
}

// ---------------- Loop ----------------
void loop() {
  
  if (WiFi.status() != WL_CONNECTED) {
    sendToLCD("Reconnecting...", "");
    buzzDenial(); 
    delay(1000); 
    digitalWrite(BUZZER, LOW);
    return;
  }
  
  if(votingClosed){
    sendToLCD("Voting Closed!", "Limit/Admin Close");
    buzzDenial(); 
    delay(2000);
    digitalWrite(BUZZER, LOW);
    return;
  }

  // Workflow Step 2: Show "Place Finger to Authenticate"
  sendToLCD("Place Finger", "to Authenticate");
  int id = getFingerprintID(); 

  if(id > 0){
    currentVoterID = id;

    // Check if voter already voted (Workflow Step 6 Denial Check)
    String voterPath = "/voters/" + String(id);
    bool hasVoted = false;

    if(Firebase.getBool(firebaseData, voterPath)){
      hasVoted = firebaseData.boolData();
    } else {
        sendToLCD("Error:", "Unregistered ID?");
        buzzDenial();
        return;
    }

    // Workflow Step 6: Already Voted Denial
    if(hasVoted){
      sendToLCD("Already Voted", "Access Denied!");
      buzzDenial(); 
      return;
    }
    
    // Workflow Step 3: Grant Access & Voting Prompt
    voterAuthenticated = true;
    waitForVote();
  } else if (id == -1){
    // Failure handled inside getFingerprintID or is a minor read error
  }
  
  // Enforce pin LOW while waiting for the next cycle (to stop continuous buzzing)
  digitalWrite(BUZZER, LOW);

  delay(500); 
}

// ---------------- Wait for Vote ----------------
void waitForVote(){
  unsigned long authStartTime = millis();
  
  // Workflow Step 3: Show "Please Vote" & Candidate list
  sendToLCD("1:UML 2:NC", "3:MOA to VOTE"); 

  while(voterAuthenticated){
    
    delay(10); 

    // Check all buttons FIRST
    for(int i=0; i<3; i++){
      
      if(digitalRead(buttons[i]) == LOW){ 
        
        if(millis() - lastPress[i] > debounceDelay){
            
          // --- VOTE PROCESSING BEGINS ---
          if(getTotalVotes() >= totalVoters){
            votingClosed = true;
            sendToLCD("Voting Closed", "Limit Reached");
            buzzDenial(); 
            return;
          }

          votes[i]++;
          lastPress[i] = millis();

          // Workflow Step 4: Voting Denial (Firebase Error)
          String path = "/votes/candidate" + String(i+1);
          if(!Firebase.setInt(firebaseData, path, votes[i])){
            sendToLCD("Firebase Vote Err", "Check Connection");
            buzzDenial(); 
            delay(2000);
            return; 
          }

          // Mark voter as voted (One-vote rule enforcement)
          String voterPath = "/voters/" + String(currentVoterID);
          Firebase.setBool(firebaseData, voterPath, true);

          // Workflow Step 4: SUCCESS FEEDBACK
          playMelodySuccess(); // CALL NEW MELODY FUNCTION
          sendVoteConfirmation(i); 

          voterAuthenticated = false; 
          delay(2000);
          return; 
        }
      }
    }
    
    // Check for Timeout Denial
    if(millis() - authStartTime > VOTE_TIMEOUT_MS){
        sendToLCD("Vote Timed Out!", "Session Ended");
        buzzDenial(); 
        voterAuthenticated = false;
        delay(2000);
        updateVoteDisplay(); 
        return; 
    }
  }
}

// ---------------- Fingerprint ----------------
int getFingerprintID(){
  
  uint8_t p = finger.getImage();
  
  if(p == FINGERPRINT_NOFINGER) return -1; 
  if(p != FINGERPRINT_OK) return -1;

  p = finger.image2Tz();
  if(p != FINGERPRINT_OK) return -1;

  p = finger.fingerFastSearch();
  
  // Workflow Step 5: "Voter Not Registered" Display
  if(p == FINGERPRINT_NOTFOUND){
    sendToLCD("Access Denied", "Not Registered");
    buzzDenial(); 
    return -1; 
  }
  
  if(p != FINGERPRINT_OK) return -1; 

  return finger.fingerID;
}

// ---------------- Helpers ----------------
int getTotalVotes(){
  return votes[0] + votes[1] + votes[2];
}

void updateVoteDisplay(){
  if(votingClosed){
    sendToLCD("== VOTING CLOSED ==", "Tally: " + String(getTotalVotes()) + "/" + String(totalVoters));
  } else {
    sendToLCD("1:UML 2:NC", "3:MOA"); 
  }
}

void sendVoteConfirmation(int idx){
  String party = (idx==0)?"UML":(idx==1)?"NC":"MOA";
  sendToLCD("Voted " + party, "Thank You!");
}
