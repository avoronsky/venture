import {Link} from "react-router-dom";
import {Contact, LegalPage} from "@/components/LegalPage";
import {LEGAL} from "@/lib/legal";

export default function Privacy() {
    const {app, operator} = LEGAL;
    return (
        <LegalPage title="Privacy policy">
            <p>
                This policy explains what information {app} collects, how it's used, who it's shared with, and the choices you have.
                {" "}{app} is a tool for founders to track fundraising, keep notes on investors, and send updates to investors.
                It is run by {operator} (“we”, “us”).
            </p>

            <h2>Information we collect</h2>
            <ul>
                <li><strong>Your account.</strong> When you sign in with Google, we receive your name, email address and profile picture.
                    We use your email address to identify you and to decide which organizations you can see.</li>
                <li><strong>What you and your teammates enter.</strong> Organizations and their members, fundraising rounds, investors and
                    their contact people (names, roles, email addresses, LinkedIn pages, websites), stages, amounts, comments and notes,
                    your private investor database, recipient lists, investor updates with a record of who each one was sent to,
                    and the cap table: names, email addresses, shareholdings, SAFE terms and option grants of founders, investors, employees and advisors.</li>
                <li><strong>Technical information.</strong> Our hosting providers keep standard logs, such as IP addresses, browser type and
                    the time of requests, to run and protect the service.</li>
                <li><strong>Browser storage.</strong> {app} keeps your sign-in session and a few preferences (theme, last opened organization,
                    round and view) in your browser's local storage. We don't use advertising or analytics cookies.</li>
            </ul>

            <h2>Google user data and Gmail</h2>
            <p>{app} asks Google for:</p>
            <ul>
                <li><strong>Basic profile</strong> (<code>openid</code>, <code>email</code>, <code>profile</code>) to sign you in.</li>
                <li><strong>Send email on your behalf</strong> (<code>gmail.send</code>), only if you use investor updates and choose to send
                    from your Gmail. Google asks for your permission at that moment.</li>
            </ul>
            <p>With Gmail access, {app} only sends the messages you write in {app} to the recipients you choose, when you click send.
                It cannot read, search or delete the mail in your mailbox. The access token Google issues is kept only in your browser's
                memory for about an hour and is never stored on our servers. We store the update you sent and, for each recipient,
                whether Gmail accepted the message and its message ID, so you can see your sending history.</p>
            <p>{app}'s use and transfer of information received from Google APIs adheres to the{" "}
                <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>,
                including the Limited Use requirements. We don't use Google user data for advertising, we don't sell it, we don't use it to
                train AI models, and people don't read it except with your permission, for security, or when the law requires it.</p>
            <p>You can remove {app}'s access to your Google account at any time at{" "}
                <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">myaccount.google.com/permissions</a>.</p>

            <h2>How we use information</h2>
            <ul>
                <li>To provide {app}: show you and your teammates your data, keep it in sync, and send the emails you ask it to send.</li>
                <li>To keep the service secure and working, and to fix problems.</li>
                <li>To reply when you contact us.</li>
                <li>To meet legal obligations.</li>
            </ul>
            <p>We don't sell personal information and don't use it for advertising.</p>

            <h2>Who can see your information</h2>
            <ul>
                <li><strong>Your organization.</strong> Data in an organization is visible to its members, according to their role
                    (owner, editor or viewer). Investor updates, recipient lists and the cap table are visible to owners only. A person with an option grant can see their own signed grants.</li>
                <li><strong>Only you.</strong> Your private investor database is visible only to you.</li>
                <li><strong>Recipients.</strong> People you send an investor update to receive that email from your Gmail address.</li>
                <li><strong>Service providers</strong> that run {app} for us, under their own privacy and security commitments:
                    Supabase (database and sign-in), GitHub (hosting the web app) and Google (sign-in and Gmail).
                    Their servers may be outside your country, including in the United States.</li>
                <li><strong>When the law requires it</strong>, or to protect the rights, property or safety of users or others.</li>
            </ul>

            <h2>Information about other people</h2>
            <p>When you add investors' contact details or send them updates, you decide what to add and who to contact.
                Make sure you have a lawful reason to do so, for example an existing business relationship, and respect people's requests
                not to be contacted.</p>

            <h2>How long we keep information</h2>
            <p>We keep your information while your account or organization exists. You can edit or delete what you've entered at any time;
                deleted data is removed from the live database right away, and from backups when they expire. To delete your account,
                contact us <Contact/>.</p>

            <h2>Security</h2>
            <p>Data is sent over encrypted connections. Access is enforced in the database itself, so each person can reach only
                the data their role allows. No system is perfectly secure, but we work to protect your information and will tell
                affected users about a breach as the law requires.</p>

            <h2>Your rights</h2>
            <p>Depending on where you live, you may have the right to access, correct, delete or export your information, and to
                object to or restrict how it's used. To make a request, contact us <Contact/>. If you are in the EU or UK, you can also
                complain to your data protection authority.</p>

            <h2>Children</h2>
            <p>{app} is a business tool and isn't meant for anyone under 16.</p>

            <h2>Changes</h2>
            <p>If we change this policy, we'll update the date above. If a change is significant, we'll tell users in the app or by email
                before it takes effect.</p>

            <h2>Contact</h2>
            <p>You can reach us <Contact/>. See also the <Link to="/terms">terms of service</Link>.</p>
        </LegalPage>
    );
}
