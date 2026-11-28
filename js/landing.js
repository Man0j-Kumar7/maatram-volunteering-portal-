// The original template's animation and transition CSS is retained in index.html.
// This script only adds a small accessibility enhancement for in-page navigation.
document.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',()=>{const target=document.querySelector(link.getAttribute('href'));if(target)target.setAttribute('tabindex','-1');}));
