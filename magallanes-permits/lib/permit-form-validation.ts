// Validate editable applicant fields; office assessment and read-only forms are exempt.
export function validatePermitForm(form:HTMLFormElement,building=false):boolean{
 const controls=Array.from(form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('input,textarea,select')).filter(control=>!control.matches(':disabled'));
 for(const control of controls){control.setCustomValidity('');if(control.required&&['text','tel','textarea'].includes(control.type)&&!control.value.trim())control.setCustomValidity('Complete this required field.');}
 if(building){
  const addressNames=['applicant.house_number','applicant.street','applicant.barangay','applicant.municipality','applicant.zip_code'];
  const addressFields=addressNames.map(name=>form.elements.namedItem(name)).filter((control):control is HTMLInputElement=>control instanceof HTMLInputElement);
  if(addressFields.length&&!addressFields.some(control=>control.value.trim()))addressFields[0].setCustomValidity('Enter the applicant address.');
 }
 return form.checkValidity();
}
export function reportPermitForm(form:HTMLFormElement){
 const invalid=form.querySelector<HTMLElement>('input:invalid,textarea:invalid,select:invalid');
 invalid?.scrollIntoView({block:'center'});invalid?.focus();form.reportValidity();
}
