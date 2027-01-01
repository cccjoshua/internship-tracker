# The writing standard

What the app asks of a resume and a cover letter, who says so, and where the code checks it. Compiled from published guides on December 23, 2026.

## Resume

| Rule | Who says it | In the app |
|---|---|---|
| One page for a master's student | CMU, MIT, Berkeley, Microsoft | Fits to one page, 10 pt minimum; asks for 10.5 pt with normal spacing |
| Verb, then what and how, then the result | Google, Microsoft, CMU, Rice | Tailoring rule 7; *Resume check*, Impact |
| Results over duties, with numbers | Harvard, MIT, Amazon, Berkeley | Tailoring rule 7. A missing number is asked for, never filled in |
| At most two lines a bullet | CMU | *Resume check*, Clarity |
| Past tense for finished work | CMU, Microsoft | Resume checklist |
| Projects and coursework count as experience | MIT, Microsoft, CMU | Projects section |
| Show work with other people | MIT, Microsoft | Resume checklist |
| Tailor to the posting, with its words where they are true | Harvard, MIT, Berkeley, Microsoft | Requirement map; keywords your Profile does not back are listed, not used |
| One column, standard headings, no tables or graphics | CMU, Berkeley | ATS check on the exported PDF |
| No soft skills in the Skills section | CMU | Tailoring rule 11 |
| Be able to explain every line | CMU | Tailoring rule 7; the *read every line* gate |

**Where they disagree.** Berkeley lists a GPA of 3.0 or higher; CMU calls it optional. The app follows your setting in Profile.

## Cover letter

| Rule | Who says it | In the app |
|---|---|---|
| Name the role and why this company, early | MIT, Harvard | First-paragraph rule. Your own reason is asked for, never made up |
| Two or three experiences, with detail the resume leaves out | MIT | Two in depth |
| Say how each one helps in this job | MIT, Harvard | Last sentence of each body paragraph |
| Do not lean on "I" | Harvard | Letter check: at most 60% of sentences start with it |
| One page, not dense | MIT, Harvard | 200–300 words |
| Address a person when you can | MIT, Harvard | Letter check |
| Thank the reader | MIT, Harvard | Letter check |

## Messages

| Rule | Who says it | In the app |
|---|---|---|
| Under 125 words | Boomerang: in 40 million emails, replies were most common from 50 to 125 words (2016; what correlates, not what causes) | `messageCheck` |
| Written for this reader and this employer, not copied | Recruiters quoted by Duke's career center | A name, the company, the question for this reader |
| Say who you are and what you applied for, with the job number | UGA's career center; the job number is our own addition | First sentence; job ID in the subject |
| *Dear*, a title and the last name; first name once they use it with you | Harvard Law, Yale, Vanderbilt. Where the title is unknown, the full name (William & Mary) | `dearOf` |
| Say your name, your program and your school first | Harvard, Yale, UChicago | First sentence |
| To an alum: what you share and where you found them; ask for advice and never for a job; 15 to 30 minutes, with a time frame | Stanford, MIT, Yale, UChicago, Rice Business | The alum message |
| Short, and mostly about them | Rice Business (it says under 75 words; ours is about 90, with your name and the role) | The alum message leaves out your example |
| Name one specific thing from the conversation, within a day | MIT, Harvard Law, UChicago | The thank-you asks for the detail |
| One follow-up, then move on | Stanford | The second message is the last |
| Close with thanks, *Sincerely,* and a signature: full name, program, school email, phone | Harvard, MIT, Yale, UChicago | `mailSign`, from your Profile |
| Few exclamation marks, no capitals, no casual words | William & Mary, Tufts | `messageCheck` |
| Say what you would like them to do | The Muse | One question |

## Writing with AI

Harvard and CMU both allow AI for editing and keywords, and both say the words must stay yours. In Greenhouse's 2026 survey of about 1,350 recruiters and hiring managers, 90% of U.S. employers said they may have turned away real people because an application looked fake or machine-written. So the app:

- writes only from facts in your Profile, and shows the source of each bullet
- keeps a fact marked `HOLD:` or `(Superseded …)` away from Claude
- flags stock phrases, unfilled `[brackets]` and sentences copied from the posting
- will not mark a resume reviewed until you say you read it

## Sources

- Harvard, Mignone Center: [Create a strong resume](https://careerservices.fas.harvard.edu/resources/create-a-strong-resume)
- MIT, Career Advising & Professional Development: [Resumes](https://capd.mit.edu/resources/resumes/), [Cover letters](https://capd.mit.edu/resources/how-to-write-cover-letters/)
- Carnegie Mellon, CPDC: [Graduate student resume guide 2026](https://www.cmu.edu/career/documents/sample-resumes-cover-letters/graduate_student_resume_guide_2026.pdf)
- UC Berkeley, Career Engagement: [Resumes](https://career.berkeley.edu/resumes/)
- Rice, Center for Career Development guides (the app's first source)
- Google: [Resume writing tips](https://services.google.com/fh/files/misc/resume-writing-tips-for-veterans-2021.pdf) (search excerpt)
- Microsoft Learn: [Write a great resume](https://learn.microsoft.com/training/modules/career-get-noticed/4-resume-writing)
- Amazon: [Resume writing tips](https://aboutamazon.com/news/workplace/amazon-job-application-resume-writing-tips) (search excerpt)
- Manners: [Harvard Law](https://hls.harvard.edu/bernard-koteen-office-of-public-interest-advising/opia-job-search-toolkit/sample-networking-emails-and-thank-you-notes), [Harvard Chan](https://www.hsph.harvard.edu/career-services/wp-content/uploads/sites/36/2017/08/Reaching-Out-and-Following-Up-by-Email.pdf), [MIT](https://capd.mit.edu/resources/professional-correspondence-samples/), [Stanford](https://alumni.stanford.edu/career-connections/cold-contacting-an-alum-here-s-what-you-should-do), [Yale](https://ocs.yale.edu/resources/sample-emails-requesting-an-informational-interview/), [UChicago](https://careeradvancement.uchicago.edu/career-toolkit/grow-your-network/templates-for-networking-emails/), [Rice Business](https://cdn.uconnectlabs.com/wp-content/uploads/sites/99/2021/08/Job-Search-for-Launch-2021-1.pdf), [Vanderbilt](https://cdn.vanderbilt.edu/vu-wpfsx/wp-content/uploads/sites/50/2024/11/VUELC-Email-Messages-Guide-Reading-Cues-for-Shifting-Tone.pdf), [William & Mary](https://wm.edu/offices/career/students/resource-library/handouts/final-professional-correspondence-2022.pdf), [Tufts](https://careers.tufts.edu/resources/professional-email-etiquette/)
- Messages: [Boomerang](https://blog.boomerangapp.com/?p=3933), [Duke](https://careerhub.students.duke.edu/blog/2021/12/14/jsj-recruiter-advice-for-reaching-out/), [UGA](https://career.uga.edu/news/5_essential_e_mail_templates_for_your_job_search), [The Muse](https://www.themuse.com/advice/ask-for-an-internship-email-examples) (search excerpts)
- Greenhouse 2026 survey, through [HR Dive](https://www.hrdive.com/news/job-candidates-ai-usage-is-obscuring-their-viability-report-finds/875232/)
