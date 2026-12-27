import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase/project-config.js';
// Authentication flow for existing Supabase project.
// Preserve current flow for compatibility; review PKCE before public release.
// Capture the callback before Supabase clears the URL fragment.
const callbackParams=new URLSearchParams(location.hash.replace(/^#/,''));
let callbackError=callbackParams.get('error_description')||new URLSearchParams(location.search).get('error_description');
const recoveryCallback=callbackParams.get('type')==='recovery';
const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{flowType:'implicit',storageKey:'ferienkasse.v1.3.auth.test',detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
let email='';
const invite=new URLSearchParams(location.search).get('invite');
const returnUrl=()=>new URL('./index.html'+(invite?'?invite='+encodeURIComponent(invite):''),location.href).href;
const authRedirect=()=>new URL('./auth.html'+(invite?'?invite='+encodeURIComponent(invite):''),location.href).href;
if(invite)$('inviteHint').hidden=false;
let redirecting=false,recovering=false,recoveryPending=recoveryCallback,requestingReset=false;
function continueToTrip(){if(!invite||redirecting||recovering||recoveryPending||callbackError)return;redirecting=true;status('Anmeldung erfolgreich. Reise wird geöffnet …');location.replace(returnUrl());}
const status=message=>{$('status').textContent=message;};
function show(user){
 $('signed').hidden=!user||recoveryPending;$('loginOptions').hidden=!!user;
 $('passwordLogin').hidden=requestingReset;$('magicOptions').hidden=requestingReset;
 $('recoverRequest').hidden=!requestingReset;$('verify').hidden=true;
 $('account').textContent=user?.email||'';
 $('authTitle').textContent=recovering?'Neues Passwort festlegen':'Anmeldung';
 $('authIntro').hidden=recovering||!!user;$('inviteHint').hidden=!invite||recovering||requestingReset;
 $('recoverHint').hidden=!recovering;$('confirmPasswordLabel').hidden=!recovering;
 $('confirmPassword').required=recovering;
 $('passwordLabel').textContent=recovering?'Neues Passwort (mindestens 8 Zeichen)':'Passwort festlegen oder ändern';
 $('returnToTrips').hidden=recovering||recoveryPending;
 $('tripsLink').href=returnUrl();
}
function showResetRequest(prefill=''){
 requestingReset=true;recovering=false;recoveryPending=false;
 $('recoverEmail').value=prefill;show(null);$('recoverEmail').focus();
}
$('forgotPassword').addEventListener('click',()=>{
 showResetRequest($('passwordEmail').value.trim());status('');
});
$('recoverCancel').addEventListener('click',()=>{
 $('passwordEmail').value=$('recoverEmail').value.trim();requestingReset=false;callbackError=null;show(null);status('');
});
$('recoverRequest').addEventListener('submit',async event=>{
 event.preventDefault();
 const address=$('recoverEmail').value.trim();
 if(!address||!$('recoverEmail').checkValidity()){status('Bitte eine gültige E-Mail-Adresse eingeben.');return;}
 $('recoverSend').disabled=true;status('Rücksetzlink wird angefordert …');
 try{
  const {error}=await client.auth.resetPasswordForEmail(address,{redirectTo:new URL('./auth.html',location.href).href});
  if(error)throw error;
  status('Wenn ein Konto zu dieser E-Mail-Adresse besteht, erhältst du einen Link zum Zurücksetzen. Prüfe auch den Spam-Ordner.');
 }catch(error){status(error.status===429?'Zu viele Anfragen. Bitte warte einige Minuten und versuche es erneut.':'Der Link konnte nicht angefordert werden. Bitte versuche es später erneut.');}
 finally{$('recoverSend').disabled=false;}
});
client.auth.onAuthStateChange((event,session)=>{
 if(event==='PASSWORD_RECOVERY'&&session?.user){
  recovering=true;recoveryPending=false;requestingReset=false;show(session.user);
  status('Bitte neues Passwort eingeben und bestätigen.');return;
 }
 if(event==='SIGNED_IN'&&!recovering&&!recoveryPending&&!callbackError){
  requestingReset=false;show(session?.user);status('Anmeldung erfolgreich.');continueToTrip();
 }
 if(event==='SIGNED_OUT'){recovering=false;recoveryPending=false;requestingReset=false;show(null);status('Abgemeldet.');}
});
$('passwordLogin').addEventListener('submit',async event=>{
 event.preventDefault();$('passwordSignIn').disabled=true;status('Anmeldung wird geprüft …');
 try{
  const {data,error}=await client.auth.signInWithPassword({email:$('passwordEmail').value.trim(),password:$('passwordValue').value});
  if(error)throw error;show(data.user);$('passwordValue').value='';status('Mit Passwort angemeldet.');continueToTrip();
 }catch(error){status('Passwort-Anmeldung fehlgeschlagen: '+error.message);}
 finally{$('passwordSignIn').disabled=false;}
});
$('passwordSignUp').addEventListener('click',async()=>{
 const email=$('passwordEmail').value.trim(),password=$('passwordValue').value;
 if(!email||!$('passwordEmail').checkValidity()){status('Bitte eine gültige E-Mail-Adresse eingeben.');return;}
 if(password.length<8){status('Bitte ein Passwort mit mindestens 8 Zeichen eingeben.');return;}
 $('passwordSignUp').disabled=true;status('Konto wird erstellt …');
 try{
  const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:authRedirect()}});
  if(error)throw error;
  $('passwordValue').value='';
  if(data.session){show(data.user);status('Konto erstellt und angemeldet.');continueToTrip();}
  else status('Registrierung erstellt. Bitte bestätige gegebenenfalls deine E-Mail und öffne danach den Einladungslink erneut, um der Reise beizutreten.');
 }catch(error){status('Registrierung fehlgeschlagen: '+error.message);}
 finally{$('passwordSignUp').disabled=false;}
});
$('setPassword').addEventListener('submit',async event=>{
 event.preventDefault();
 const newPassword=$('newPassword').value;
 if(newPassword.length<8){status('Bitte mindestens 8 Zeichen verwenden.');return;}
 if(recovering&&newPassword!==$('confirmPassword').value){status('Die Passwörter stimmen nicht überein.');return;}
 $('setPasswordButton').disabled=true;status('Passwort wird gespeichert …');
 try{
  const {data,error}=await client.auth.updateUser({password:newPassword});
  if(error)throw error;
  $('newPassword').value='';$('confirmPassword').value='';
  recovering=false;recoveryPending=false;show(data.user);
  status('Passwort gespeichert. Du kannst dich künftig damit anmelden.');
 }catch(error){status('Passwort konnte nicht gespeichert werden: '+error.message);}
 finally{$('setPasswordButton').disabled=false;}
});
$('login').addEventListener('submit',async event=>{
 event.preventDefault();email=$('email').value.trim();$('send').disabled=true;status('Anmeldelink wird angefordert …');
 try{
  const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:new URL('./auth.html',location.href).href}});
  if(error)throw error;
  $('verify').hidden=false;
  status('E-Mail angefordert. Öffne den Magic Link. Falls du einen Code erhältst, kannst du ihn unten eingeben.');
 }catch(error){status('Anforderung fehlgeschlagen: '+error.message);}
 finally{$('send').disabled=false;}
});
$('verify').addEventListener('submit',async event=>{
 event.preventDefault();status('Code wird geprüft …');
 try{const {data,error}=await client.auth.verifyOtp({email,token:$('token').value.trim(),type:'email'});if(error)throw error;show(data.user);status('Anmeldung erfolgreich (Test).');}
 catch(error){status('Codeprüfung fehlgeschlagen: '+error.message);}
});
$('logout').addEventListener('click',async()=>{
 const {error}=await client.auth.signOut();if(error){status(error.message);return;}show(null);status('Abgemeldet.');
});
status('Sitzung wird geprüft …');
try{
 const {data:{session},error}=await client.auth.getSession();
 if(error)throw error;
 if(callbackError){
  showResetRequest();status('Dieser Link ist ungültig oder abgelaufen. Bitte fordere einen neuen Link an.');
 }else if(recovering){
  show(session?.user||null);status('Bitte neues Passwort eingeben und bestätigen.');
 }else if(recoveryPending){
  // The SDK emits PASSWORD_RECOVERY after verifying the link. Do not redirect meanwhile.
  if(!session?.user){showResetRequest();status('Der Rücksetzlink konnte nicht bestätigt werden. Bitte fordere einen neuen Link an.');}
  else{show(session.user);status('Rücksetzlink wird geprüft …');}
 }else{
  show(session?.user||null);status(session?.user?'Angemeldet.':'Noch nicht angemeldet. Melde dich an oder erstelle ein Konto.');if(session?.user)continueToTrip();
 }
}catch(error){if(recoveryPending||callbackError){showResetRequest();status('Dieser Link ist ungültig oder abgelaufen. Bitte fordere einen neuen Link an.');}else{show(null);status('Anmeldung konnte nicht abgeschlossen werden: '+error.message);}}
