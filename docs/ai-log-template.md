# VORTEX CRM - AI Use Log

## How I used AI

I used AI as a working assistant while developing this individual CRM project. I asked it to help me plan the data model, create fictional source data, write and review SQL, build the dashboard screens, and explain deployment errors. I also used it to organise my project report and activation plan.

## What AI got wrong

Some generated files were uploaded to the wrong GitHub folders. Vercel then showed missing-module errors because the import paths did not match the repository structure. Later, the build log also showed a duplicated `ReactNode` import and TypeScript errors involving parameters with implicit `any` types.

AI suggestions also needed checking against the actual project. A plausible answer was not enough: I had to compare file paths with GitHub and read the Vercel build log to find the specific problems.

## How I checked and corrected the work

I checked the folder structure in GitHub and compared it with the import paths in the code. I used the Vercel logs to identify the missing modules and type errors, then corrected the file locations, imports and types before checking the deployment again.

I also checked the CRM's figures against the dashboard and data-quality screens. The records use fictional names and `example.test` email addresses. The app is read-only, and the segments require valid marketing consent; the demo does not send messages.

## What I learned

I learned that an email address should not be the permanent CRM identifier. The project uses a separate `contact_id`, applies an explicit matching order, and sends uncertain identity matches for review instead of merging them automatically.

AI helped me move faster, but I still needed to inspect the data, repository structure and deployment output. Checking those details helped me catch mistakes that were not obvious from the generated code alone.