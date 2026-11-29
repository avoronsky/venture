import {Link} from "react-router-dom";
import {Contact, LegalPage} from "@/components/LegalPage";
import {LEGAL} from "@/lib/legal";

export default function Terms() {
    const {app, operator, jurisdiction} = LEGAL;
    return (
        <LegalPage title="Terms of service">
            <p>
                These terms govern your use of {app}, run by {operator} (“we”, “us”). By signing in or using {app}, you agree to them.
                If you use {app} for a company, you confirm you may agree on its behalf.
            </p>

            <h2>The service</h2>
            <p>{app} helps founders track fundraising: organizations and rounds, investors and their contacts, comments, a private
                investor database, and investor updates sent from your own Gmail. We may change, add or remove features over time.</p>

            <h2>Your account</h2>
            <ul>
                <li>You sign in with a Google account. Keep it secure; you're responsible for what happens under your account.</li>
                <li>Organization owners decide who joins their organization and with which role, and are responsible for those choices.</li>
                <li>If you think someone has accessed your account without permission, contact us <Contact/>.</li>
            </ul>

            <h2>Your content</h2>
            <p>You keep all rights to what you and your teammates put into {app}. You give us permission to store, process and display
                it only as needed to run {app} for you. You're responsible for your content and for having the right to use it,
                including other people's contact details. Our <Link to="/privacy">privacy policy</Link> explains how we handle it.</p>

            <h2>Sending email</h2>
            <p>Investor updates are sent from your Gmail account, by you. You agree to:</p>
            <ul>
                <li>send only to people you have a relationship with or a lawful reason to contact, and honor requests to stop;</li>
                <li>follow the laws that apply to your emails, including anti-spam and privacy laws;</li>
                <li>follow Google's terms and Gmail's program policies, including its sending limits.</li>
            </ul>
            <p>Delivery depends on Google and on recipients' mail servers; we can't guarantee every message arrives.</p>

            <h2>Acceptable use</h2>
            <p>Don't use {app} to:</p>
            <ul>
                <li>break the law or others' rights, or store content you aren't allowed to have;</li>
                <li>send spam, phishing or misleading messages;</li>
                <li>try to get around access controls, see data you weren't given, or disrupt the service;</li>
                <li>copy, resell or overload the service, or scrape it with automated tools beyond normal use.</li>
            </ul>

            <h2>Availability</h2>
            <p>We try to keep {app} running and your data safe, but the service is provided “as is” and “as available”, without warranties
                of any kind, to the extent the law allows. Keep your own copy of anything important; the pipeline and investor database can
                be exported.</p>

            <h2>Liability</h2>
            <p>To the extent the law allows, we aren't liable for indirect or consequential losses, such as lost profits, lost data or a
                failed fundraise, and our total liability for any claim is limited to the amount you paid us for {app} in the 12 months
                before it, or EUR 100 if you paid nothing. Nothing in these terms limits liability that can't be limited by law.</p>

            <h2>Ending use</h2>
            <p>You can stop using {app} at any time and delete your data, or ask us to delete your account. We may suspend or end access
                if you break these terms or to protect the service or other users, and will tell you when we reasonably can.</p>

            <h2>Changes to these terms</h2>
            <p>We may update these terms. We'll change the date above and, for significant changes, tell users in the app or by email before
                they take effect. Continuing to use {app} after that means you accept the new terms.</p>

            <h2>Law</h2>
            <p>{jurisdiction
                ? <>These terms are governed by the laws of {jurisdiction}, and disputes go to its courts,</>
                : <>These terms are governed by the laws of the place where {operator} is established, and disputes go to its courts,</>}
                {" "}unless the law of your country gives you the right to use its laws or courts.</p>

            <h2>Contact</h2>
            <p>Questions about these terms? Contact us <Contact/>.</p>
        </LegalPage>
    );
}
